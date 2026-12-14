// Limite de instâncias por licença (Paulo, 2026-12-13).
// Regra clara: o slot é da instância criada. Contam todas as instâncias
// existentes na instalação; excluir libera a vaga na hora; parar/desativar
// NÃO libera. O limite vem do servidor de licenças WooTech — editar .env ou
// banco local não altera o teto (anti-bypass), e o heartbeat reporta o uso.
export interface InstanceLimitDecision {
  allowed: boolean;
  used: number;
  max: number;
  message: string;
}

export function decideInstanceCreation(used: number, max: number): InstanceLimitDecision {
  const safeMax = Math.max(0, Math.floor(max));
  const safeUsed = Math.max(0, Math.floor(used));
  if (safeUsed < safeMax) {
    return { allowed: true, used: safeUsed, max: safeMax, message: `${safeUsed} de ${safeMax} instância(s) em uso.` };
  }
  return {
    allowed: false, used: safeUsed, max: safeMax,
    message: `Limite de ${safeMax} instância(s) da sua licença atingido (${safeUsed} em uso). ` +
      `Exclua uma instância para liberar vaga ou faça upgrade da licença no painel WooTech, em Autohospedar / Gerar stack.`,
  };
}

interface CacheEntry { max: number; fetchedAt: number }
let cache: CacheEntry | null = null;
const FRESH_MS = 5 * 60 * 1000;
const STALE_GRACE_MS = 7 * 24 * 3600 * 1000; // servidor fora do ar não trava quem já validou

export class LicenseLimitError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status = 403) {
    super(message); this.name = "CommercialRuleError"; this.code = code; this.status = status;
  }
}

/** null = SaaS central: vale a quota do plano de cada cliente, nunca um teto global. */
export async function resolveLicenseMaxInstances(
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
  now: number = Date.now(),
): Promise<number | null> {
  const key = env.LICENSE_KEY?.trim();
  if (!key) return null;
  // A central WooTech também tem LICENSE_KEY para o gate de boot, mas vende
  // instâncias por plano/tenant. O teto global só vale na instalação do cliente.
  if ((env.DEPLOYMENT_MODE || "CENTRAL").toUpperCase() === "CENTRAL") return null;
  if (cache && now - cache.fetchedAt < FRESH_MS) return cache.max;
  const server = (env.LICENSE_SERVER_URL || "https://api.wootech.com.br").replace(/\/$/, "");
  try {
    const res = await fetchImpl(`${server}/api/license/check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, domain: env.CLIENT_DOMAIN || undefined }),
      signal: AbortSignal.timeout(8000),
    });
    const body: any = await res.json().catch(() => ({}));
    if (!res.ok || body?.valid !== true) {
      cache = null;
      throw new LicenseLimitError("license_invalid",
        "Licença autohospedada inválida, suspensa ou expirada. Novas instâncias estão bloqueadas; as existentes seguem funcionando. Regularize no painel WooTech, em Autohospedar / Gerar stack.");
    }
    const max = Number(body?.data?.limits?.maxInstances);
    if (!Number.isFinite(max) || max < 0) throw new Error("limite ausente na resposta");
    cache = { max: Math.floor(max), fetchedAt: now };
    return cache.max;
  } catch (error) {
    if (error instanceof LicenseLimitError) throw error;
    if (cache && now - cache.fetchedAt < STALE_GRACE_MS) return cache.max;
    throw new LicenseLimitError("license_unreachable",
      "Não foi possível validar a licença agora. Novas instâncias estão temporariamente bloqueadas; as existentes seguem funcionando. Tente de novo em alguns minutos.", 503);
  }
}

export function __resetLicenseLimitCache() { cache = null; }
