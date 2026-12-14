/**
 * Helpers puros de segurança HTTP (pentest 2026-12-14): headers, CORS por
 * allowlist, callbackUrl pós-login e ações conhecidas do NextAuth.
 * Sem imports de Node/Next para poderem rodar também no front estático.
 */

export const SECURITY_HEADERS: Record<string, string> = {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Content-Security-Policy": [
        "default-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
        "object-src 'none'",
        "img-src 'self' data: blob: https:",
        "font-src 'self' data: https:",
        "style-src 'self' 'unsafe-inline' https:",
        "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
        "connect-src 'self' https: wss:",
    ].join("; "),
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
};

/** Origens do painel autorizadas a chamar a API com credenciais. */
export const CORS_ALLOWED_ORIGINS = [
    "https://hub.wootech.com.br",
    "https://woohub-front.pages.dev",
    "https://api.wootech.com.br",
];

export function corsAllowedOrigin(origin: string | null | undefined, extra: string[] = []): string | null {
    if (!origin) return null;
    const normalized = origin.replace(/\/$/, "");
    const allow = new Set([...CORS_ALLOWED_ORIGINS, ...extra.map((o) => o.replace(/\/$/, ""))]);
    return allow.has(normalized) ? normalized : null;
}

/**
 * callbackUrl pós-login: só caminho relativo interno ou origem da allowlist
 * (painel/API). Qualquer outra coisa (externo, protocol-relative, javascript:)
 * cai no destino padrão — fecha o open redirect do pentest (item 7).
 */
export function sanitizeCallbackUrl(raw: string | null | undefined, fallback = "/dashboard"): string {
    if (!raw) return fallback;
    const value = raw.trim();
    if (!value) return fallback;
    // Caminho relativo interno (sem // nem /\ que viram host externo).
    if (value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")) {
        return value;
    }
    try {
        const url = new URL(value);
        if (corsAllowedOrigin(url.origin)) return url.toString();
    } catch {
        return fallback;
    }
    return fallback;
}

/** Ações reais do NextAuth + rotas próprias sob /api/auth. O resto é 404 JSON. */
const KNOWN_AUTH_ACTIONS = new Set([
    "signin",
    "signout",
    "callback",
    "session",
    "csrf",
    "providers",
    "register",
    "mfa",
    "error",
    "verify-request",
]);

export function isKnownAuthPath(pathname: string): boolean {
    if (!pathname.startsWith("/api/auth/")) return true;
    const action = pathname.slice("/api/auth/".length).split("/")[0];
    return KNOWN_AUTH_ACTIONS.has(action);
}
