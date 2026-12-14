import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { createLicense } from "@/lib/license";
import { audit } from "@/lib/audit";
import {
  SELF_HOST_PLANS, SELF_HOST_SETUP_CENTS, SELF_HOST_VERSION,
  normalizeDomain, sha256Hex,
} from "@/lib/self-host";

export const dynamic = "force-dynamic";

// Área "Autohospedar / Gerar stack": o painel gera o pacote, o cliente
// hospeda na VPS dele. Guardamos só licença/instalação/heartbeat.
const schema = z.object({
  plan: z.enum(["mensal", "semestral", "anual"]),
  domain: z.string().min(4).max(253),
  email: z.string().email(),
  company: z.string().min(2).max(120),
  maxInstances: z.number().int().min(1).max(200).default(5),
  maxUsers: z.number().int().min(1).max(500).default(10),
  profile: z.enum(["essencial", "recomendado", "escala"]).default("recomendado"),
  mode: z.enum(["dados-cliente", "stack-cliente"]).default("dados-cliente"),
  dbHost: z.string().min(4).max(253).optional(),
  dbName: z.string().min(1).max(63).regex(/^[a-zA-Z0-9_-]+$/).optional(),
  minioEndpoint: z.string().url().optional(),
  minioBucket: z.string().min(3).max(63).regex(/^[a-z0-9][a-z0-9.-]*$/).optional(),
});

function canGenerate(user: { isMegaAdmin: boolean; role: string; tenantRole: string | null }) {
  return user.isMegaAdmin || user.role === "SUPERADMIN" || user.role === "SUPER_ADMIN"
    || user.tenantRole === "OWNER" || user.tenantRole === "ADMIN";
}

function publicView(lic: any) {
  const sh = lic.metadata?.selfHost ?? {};
  return {
    id: lic.id, status: lic.status, company: lic.issuedTo, email: lic.issuedToEmail,
    plan: sh.plan, mode: sh.mode ?? "stack-cliente", priceCents: sh.priceCents, setupCents: SELF_HOST_SETUP_CENTS,
    domain: sh.domain, profile: sh.profile, maxInstances: lic.maxInstances,
    maxUsers: lic.maxUsers, expiresAt: lic.expiresAt, createdAt: lic.createdAt,
    installationId: sh.installationId, version: sh.reportedVersion ?? null,
    reportedInstances: sh.reportedInstances ?? null, overLimit: Boolean(sh.overLimit),
    lastHeartbeatAt: sh.lastHeartbeatAt ?? null,
    downloadAvailable: Boolean(sh.downloadHash && !sh.downloadUsedAt
      && sh.downloadExpiresAt && new Date(sh.downloadExpiresAt) > new Date()),
  };
}

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ status: false, message: "Não autenticado." }, { status: 401 });
  const licenses = await prisma.license.findMany({
    where: user.isMegaAdmin
      ? { metadata: { path: ["selfHost", "kind"], equals: "autohospedado" } }
      : { issuedToEmail: user.email ?? "", metadata: { path: ["selfHost", "kind"], equals: "autohospedado" } },
    orderBy: { createdAt: "desc" }, take: 50,
  });
  return NextResponse.json({
    status: true,
    data: {
      plans: Object.values(SELF_HOST_PLANS), setupCents: SELF_HOST_SETUP_CENTS,
      version: SELF_HOST_VERSION, installations: licenses.map(publicView),
    },
  });
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ status: false, message: "Não autenticado." }, { status: 401 });
  if (!canGenerate(user)) {
    return NextResponse.json({ status: false, message: "Só o dono ou administrador da conta gera a stack." }, { status: 403 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ status: false, message: "Confira plano, domínio, e-mail e recursos.", error: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;
  const domain = normalizeDomain(input.domain);
  if (!domain) {
    return NextResponse.json({ status: false, message: "Domínio inválido. Use o domínio do cliente, ex.: hub.suaempresa.com.br." }, { status: 400 });
  }
  if (input.mode === "dados-cliente" && (!input.dbHost || !input.dbName || !input.minioEndpoint || !input.minioBucket)) {
    return NextResponse.json({ status: false, message: "Informe host/banco do seu Postgres ou Supabase e endpoint/bucket do seu MinIO (sem senha)." }, { status: 400 });
  }
  const plan = SELF_HOST_PLANS[input.plan];
  const expiresAt = new Date(Date.now() + plan.months * 30 * 24 * 3600 * 1000);
  const installationId = crypto.randomUUID();
  const downloadToken = crypto.randomBytes(32).toString("base64url");

  const license = await createLicense({
    type: "PROFESSIONAL", issuedTo: input.company, issuedToEmail: input.email,
    maxInstances: input.maxInstances, maxUsers: input.maxUsers, maxTenants: 1,
    expiresAt, features: ["autohospedado", `plano-${input.plan}`],
  });
  const updated = await prisma.license.update({
    where: { id: license.id },
    data: {
      metadata: {
        selfHost: {
          kind: "autohospedado", mode: input.mode, plan: input.plan, priceCents: plan.priceCents,
          dbHost: input.dbHost ?? null, dbName: input.dbName ?? null,
          minioEndpoint: input.minioEndpoint ?? null, minioBucket: input.minioBucket ?? null,
          domain, profile: input.profile, installationId,
          tenantId: user.tenantId, createdById: user.id,
          downloadHash: sha256Hex(downloadToken),
          downloadExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          downloadUsedAt: null, reportedVersion: null, lastHeartbeatAt: null,
        },
      },
    },
  });
  await audit({
    actorUserId: user.id, tenantId: user.tenantId ?? undefined,
    action: "selfhost.stack.generated", resource: "License", resourceId: license.id,
    metadata: { domain, plan: input.plan, installationId },
  }).catch(() => undefined);

  return NextResponse.json({
    status: true,
    message: "Stack gerada. Baixe o pacote agora: o link vale 15 minutos e é de uso único.",
    data: {
      installation: publicView(updated),
      downloadUrl: `/api/self-host/download?token=${downloadToken}`,
      downloadExpiresInMinutes: 15,
    },
  }, { status: 201 });
}
