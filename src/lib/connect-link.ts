// Link público de conexão da instância: o cliente abre, escaneia o QR e
// conecta sem entrar no painel. Token assinado (HMAC-SHA256), com validade e
// versão revogável guardada em Session.config.connectLink.version — gerar um
// link novo invalida o anterior.
import { createHmac, timingSafeEqual } from "node:crypto";

export const CONNECT_LINK_TTL_DAYS = 7;
export const HUB_BASE_URL = (process.env.NEXT_PUBLIC_HUB_URL || "https://hub.wootech.com.br").replace(/\/$/, "");

export interface ConnectLinkConfig {
    version: number;
    clientEmail?: string | null;
    clientPhone?: string | null;
    createdAt?: string;
    lastDisconnectAlertAt?: string | null;
}

export function readConnectConfig(config: unknown): ConnectLinkConfig {
    const raw = (config && typeof config === "object" ? (config as Record<string, unknown>).connectLink : null) as
        | Partial<ConnectLinkConfig>
        | null;
    return {
        version: typeof raw?.version === "number" ? raw.version : 0,
        clientEmail: raw?.clientEmail ?? null,
        clientPhone: raw?.clientPhone ?? null,
        createdAt: raw?.createdAt,
        lastDisconnectAlertAt: raw?.lastDisconnectAlertAt ?? null,
    };
}

export function mergeConnectConfig(config: unknown, patch: Partial<ConnectLinkConfig>): Record<string, unknown> {
    const base = config && typeof config === "object" ? { ...(config as Record<string, unknown>) } : {};
    base.connectLink = { ...readConnectConfig(config), ...patch };
    return base;
}

function secret(): string {
    const value = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || process.env.CONNECT_LINK_SECRET;
    if (!value) throw new Error("AUTH_SECRET não configurado para assinar o link de conexão");
    return value;
}

function sign(payloadB64: string): string {
    return createHmac("sha256", secret()).update(`woohub-connect:${payloadB64}`).digest("base64url");
}

export interface ConnectTokenPayload {
    sid: string; // sessionId da instância
    v: number; // versão revogável
    exp: number; // epoch ms
}

export function createConnectToken(sessionId: string, version: number, ttlDays = CONNECT_LINK_TTL_DAYS): string {
    const payload: ConnectTokenPayload = { sid: sessionId, v: version, exp: Date.now() + ttlDays * 86_400_000 };
    const b64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${b64}.${sign(b64)}`;
}

export function verifyConnectToken(token: string | null | undefined): ConnectTokenPayload | null {
    if (!token || typeof token !== "string") return null;
    const [b64, signature] = token.split(".");
    if (!b64 || !signature) return null;
    const expected = sign(b64);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
        const payload = JSON.parse(Buffer.from(b64, "base64url").toString("utf8")) as ConnectTokenPayload;
        if (!payload.sid || typeof payload.v !== "number" || !payload.exp || payload.exp < Date.now()) return null;
        return payload;
    } catch {
        return null;
    }
}

export function connectLinkUrl(token: string): string {
    return `${HUB_BASE_URL}/conectar?token=${encodeURIComponent(token)}`;
}

export function supportUrl(): string {
    return `${HUB_BASE_URL}/suporte`;
}
