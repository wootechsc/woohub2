import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { safeFetch, SsrfError } from "@/lib/security/ssrf";
import { audit } from "@/lib/audit";
import { invalidateQuotaCache } from "@/lib/quota";
import { assertPlanForMode, CommercialRuleError } from "@/lib/commercial";
import { filterOnboardingPlans, onboardingInfrastructure, onboardingSchema } from "@/lib/onboarding";
import { invalidateTrialGate, readTrial3h, trialInfo } from "@/lib/trial";

async function checkEndpoint(rawUrl: string | undefined, label: string) {
    if (!rawUrl) return { label, configured: false, reachable: false, status: null, message: "Não configurado" };
    try {
        const result = await safeFetch(rawUrl, { method: "GET", timeoutMs: 8_000, maxBytes: 16_384 });
        return {
            label,
            configured: true,
            reachable: result.status >= 200 && result.status < 300,
            status: result.status,
            message: result.status >= 200 && result.status < 300 ? "Conexão validada" : `O endpoint respondeu HTTP ${result.status}`,
        };
    } catch (error) {
        const message = error instanceof SsrfError ? error.message : "Não foi possível conectar ao endpoint";
        return { label, configured: true, reachable: false, status: null, message };
    }
}

export async function GET(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user?.tenantId) return NextResponse.json({ status: false, message: "Entre na sua conta para continuar" }, { status: 401 });
    const tenant = await prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { id: true, name: true, features: true, resellerId: true, subscriptions: { include: { plan: true }, take: 1 } },
    });
    const sub = tenant?.subscriptions?.[0];
    const hasActiveSubscription = Boolean(sub && (sub.status === "ACTIVE" || sub.status === "TRIALING") && sub.currentPeriodEnd.getTime() > Date.now());
    return NextResponse.json({ status: true, data: { ...tenant, trial: trialInfo(readTrial3h(tenant?.features), hasActiveSubscription) } });
}

export async function POST(request: NextRequest) {
    try {
    const user = await getAuthenticatedUser(request);
    if (!user?.tenantId || !user.id) return NextResponse.json({ status: false, message: "Entre na sua conta para continuar" }, { status: 401 });

    const parsed = onboardingSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) return NextResponse.json({ status: false, code: "ONBOARDING_INVALID", message: parsed.error.issues[0]?.message || "Revise os dados do onboarding", errors: parsed.error.flatten() }, { status: 400 });

    const { customerType, planCode, domain, supabaseUrl, minioUrl } = parsed.data;
    const isReseller = customerType === "RESELLER";
    const [supabase, minio] = isReseller ? await Promise.all([
        checkEndpoint(supabaseUrl, "Dados dos clientes"),
        checkEndpoint(minioUrl, "Arquivos dos clientes"),
    ]) : [
        { label: "Dados dos clientes", configured: false, reachable: false, status: null, message: "Pronto" },
        { label: "Arquivos dos clientes", configured: false, reachable: false, status: null, message: "Pronto" },
    ];
    const connectionErrors = [supabase, minio].filter((item) => item.configured && !item.reachable);
    if (connectionErrors.length) {
        return NextResponse.json({ status: false, code: "INTEGRATION_UNREACHABLE", message: "Não foi possível validar todas as conexões", data: { checks: [supabase, minio] } }, { status: 422 });
    }

    const candidate = await prisma.plan.findFirst({ where: { code: planCode, status: "ACTIVE", resellerId: null } });
    const plan = candidate && filterOnboardingPlans([candidate], customerType)[0] ? candidate : null;
    if (!plan) return NextResponse.json({ status: false, message: "Plano não encontrado ou indisponível" }, { status: 404 });
    const mode = plan.commercialMode;
    assertPlanForMode({ plan, mode, resellerId: null });

    const existing = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { features: true, resellerId: true } });
    const previous = (existing?.features && typeof existing.features === "object" && !Array.isArray(existing.features)) ? existing.features as Record<string, unknown> : {};
    const now = new Date();
    // Conta teste de 3h (cadastro novo SaaS): selecionar o plano libera o uso.
    // Sem o marcador (contas existentes/revenda), vale o trial anterior do plano.
    const trial3h = customerType === "DIRECT" ? readTrial3h(previous) : null;
    const trialDays = plan.trialDays > 0 ? plan.trialDays : 7;
    const existingSub = trial3h
        ? await prisma.subscription.findUnique({ where: { tenantId: user.tenantId }, select: { status: true, currentPeriodEnd: true } })
        : null;
    const keepPeriodEnd = existingSub && existingSub.status === "ACTIVE" && existingSub.currentPeriodEnd.getTime() > now.getTime()
        ? existingSub.currentPeriodEnd : null;
    const periodEnd = trial3h
        ? (keepPeriodEnd ?? new Date(now.getTime() + (plan.period === "YEARLY" ? 365 : 30) * 24 * 60 * 60 * 1000))
        : new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);
    const subscriptionStatus = trial3h ? "ACTIVE" : "TRIALING";
    const trialEndsAt = trial3h ? new Date(trial3h.endsAt) : periodEnd;

    const result = await prisma.$transaction(async (tx) => {
        let resellerId = existing?.resellerId ?? null;
        if (customerType === "RESELLER" && !resellerId) {
            const reseller = await tx.reseller.create({
                data: { name: `${user.email} — Revenda Woohub`, slug: `revenda-${user.id.slice(-10).toLowerCase()}`, ownerId: user.id, maxInstances: Math.max(10, plan.maxInstances), maxTenants: Math.max(5, plan.maxUsers), features: plan.features ?? {} },
            });
            resellerId = reseller.id;
        }
        const features = {
            ...previous,
            ...(trial3h ? { trial3h: { ...trial3h, planSelectedAt: trial3h.planSelectedAt ?? now.toISOString() } } : {}),
            onboarding: { completed: true, completedAt: now.toISOString(), customerType, planCode, domain: domain || null, infrastructure: onboardingInfrastructure(customerType), connections: { supabase: isReseller ? supabaseUrl || null : null, minio: isReseller ? minioUrl || null : null, validatedAt: isReseller ? now.toISOString() : null } },
        };
        const tenant = await tx.tenant.update({ where: { id: user.tenantId! }, data: { resellerId, commercialMode: mode, maxInstances: plan.maxInstances, features } });
        const subscription = await tx.subscription.upsert({
            where: { tenantId: tenant.id },
            update: { planId: plan.id, commercialMode: mode, contractedMaxInstances: plan.maxInstances, contractedMaxUsers: plan.maxUsers, contractedMaxInstallations: plan.maxInstallations, termsVersion: plan.updatedAt.toISOString(), status: subscriptionStatus, currentPeriodStart: now, currentPeriodEnd: periodEnd, trialEndsAt, canceledAt: null, suspendedAt: null },
            create: { tenantId: tenant.id, planId: plan.id, commercialMode: mode, contractedMaxInstances: plan.maxInstances, contractedMaxUsers: plan.maxUsers, contractedMaxInstallations: plan.maxInstallations, termsVersion: plan.updatedAt.toISOString(), status: subscriptionStatus, currentPeriodStart: now, currentPeriodEnd: periodEnd, trialEndsAt },
        });
        return { tenant, subscription, resellerId };
    });

    invalidateQuotaCache(user.tenantId);
    invalidateTrialGate(user.tenantId);
    await audit({ tenantId: user.tenantId, actorUserId: user.id, actorLabel: user.email || "usuário", action: "onboarding.completed", resource: "tenant", resourceId: user.tenantId, metadata: { customerType, planCode, infrastructure: onboardingInfrastructure(customerType), supabaseValidated: supabase.reachable, minioValidated: minio.reachable } });
    return NextResponse.json({ status: true, message: "Tudo pronto para conectar seu número", data: { plan: plan.code, customerType, resellerId: result.resellerId, checks: isReseller ? [supabase, minio] : [], infrastructure: onboardingInfrastructure(customerType), stack: { ready: true, domain: domain || null, nextStep: isReseller ? "Sua operação está pronta. Crie a primeira instância para seu cliente." : "Crie sua primeira instância e escaneie o QR Code." } } }, { status: 201 });
    } catch (error) {
        if (error instanceof CommercialRuleError) return NextResponse.json({ status: false, code: error.code, message: error.message }, { status: error.status });
        throw error;
    }
}
