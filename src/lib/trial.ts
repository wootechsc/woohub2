/**
 * Conta teste de 3 horas (decisão do Paulo, 2026-12-14).
 *
 * Cadastro novo (SaaS) entra em teste de 3h a partir do registro, sem plano
 * selecionado. Ao expirar sem plano, o uso da API/instâncias é bloqueado com
 * mensagem pedindo selecionar um plano; selecionar o plano no onboarding
 * libera. Contas existentes (sem o marcador `features.trial3h`) não são
 * afetadas — o marcador só nasce no registro de contas novas.
 */

export const TRIAL_3H_MS = 3 * 60 * 60 * 1000;

export const TRIAL_EXPIRED_MESSAGE =
    "Seu teste gratuito de 3 horas terminou. Selecione um plano para continuar usando a API e suas instâncias.";

export interface Trial3h {
    kind: "teste-3h";
    startedAt: string;
    endsAt: string;
    planSelectedAt: string | null;
}

export function newTrial3h(now = new Date()): Trial3h {
    return {
        kind: "teste-3h",
        startedAt: now.toISOString(),
        endsAt: new Date(now.getTime() + TRIAL_3H_MS).toISOString(),
        planSelectedAt: null,
    };
}

export function readTrial3h(features: unknown): Trial3h | null {
    if (!features || typeof features !== "object" || Array.isArray(features)) return null;
    const raw = (features as Record<string, unknown>).trial3h;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const t = raw as Record<string, unknown>;
    if (t.kind !== "teste-3h" || typeof t.endsAt !== "string") return null;
    return {
        kind: "teste-3h",
        startedAt: typeof t.startedAt === "string" ? t.startedAt : t.endsAt,
        endsAt: t.endsAt,
        planSelectedAt: typeof t.planSelectedAt === "string" ? t.planSelectedAt : null,
    };
}

export type TrialState = "none" | "active" | "expired" | "plan_selected";

/**
 * Estado do teste. `hasActiveSubscription` (assinatura ACTIVE/TRIALING vigente)
 * também libera, mesmo se o marcador não tiver planSelectedAt — consistência
 * de dados nunca deve travar quem já tem plano.
 */
export function trialState(
    trial: Trial3h | null,
    hasActiveSubscription: boolean,
    now = new Date(),
): TrialState {
    if (!trial) return "none";
    if (trial.planSelectedAt || hasActiveSubscription) return "plan_selected";
    return new Date(trial.endsAt).getTime() > now.getTime() ? "active" : "expired";
}

/** Rotas que continuam acessíveis com o teste expirado (selecionar plano/pagar/sair). */
const TRIAL_EXPIRED_ALLOW_PREFIXES = [
    "/api/onboarding",
    "/api/plans",
    "/api/auth",
    "/api/subscriptions",
    "/api/payments",
    "/api/invoices",
    "/api/system/health",
];

export function trialExpiredAllowsPath(pathname: string): boolean {
    return TRIAL_EXPIRED_ALLOW_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function trialInfo(trial: Trial3h | null, hasActiveSubscription: boolean, now = new Date()) {
    if (!trial) return null;
    const state = trialState(trial, hasActiveSubscription, now);
    return {
        kind: trial.kind,
        startedAt: trial.startedAt,
        endsAt: trial.endsAt,
        planSelectedAt: trial.planSelectedAt,
        state,
        remainingMs: Math.max(0, new Date(trial.endsAt).getTime() - now.getTime()),
    };
}

// ---------------------------------------------------------------------------
// Gate com cache curto (proxy roda em toda requisição /api autenticada).
// ---------------------------------------------------------------------------

interface GateEntry {
    blocked: boolean;
    expiresAt: number;
}

const gateCache = new Map<string, GateEntry>();
const GATE_CACHE_MS = 15_000;

export function invalidateTrialGate(tenantId: string): void {
    gateCache.delete(tenantId);
}

/** true = teste de 3h expirado sem plano selecionado (bloquear API/instâncias). */
export async function isTrialExpiredBlocked(tenantId: string): Promise<boolean> {
    const cached = gateCache.get(tenantId);
    if (cached && cached.expiresAt > Date.now()) return cached.blocked;

    const { prisma } = await import("./prisma");
    const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
            features: true,
            subscriptions: {
                select: { status: true, currentPeriodEnd: true },
                take: 1,
            },
        },
    });
    const trial = readTrial3h(tenant?.features);
    const sub = tenant?.subscriptions?.[0];
    const hasActiveSubscription = Boolean(
        sub &&
            (sub.status === "ACTIVE" || sub.status === "TRIALING") &&
            sub.currentPeriodEnd.getTime() > Date.now(),
    );
    const blocked = trialState(trial, hasActiveSubscription) === "expired";
    // Só cacheia "liberado": proxy e rotas são bundles separados, então a
    // invalidação do onboarding não alcança este cache — quem está bloqueado
    // precisa liberar na primeira requisição após selecionar o plano.
    if (!blocked) gateCache.set(tenantId, { blocked, expiresAt: Date.now() + GATE_CACHE_MS });
    else gateCache.delete(tenantId);
    return blocked;
}

/** Teste de 3h ainda vigente (capacidade de instância durante o teste). */
export async function isTrial3hActive(tenantId: string): Promise<boolean> {
    const { prisma } = await import("./prisma");
    const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { features: true },
    });
    return trialState(readTrial3h(tenant?.features), false) === "active";
}
