// Separação front/back (2026-12-13): painel estático no Cloudflare Pages
// (hub.wootech.com.br) consumindo a API pública na VPS (api.wootech.com.br).
// No monolito NEXT_PUBLIC_API_URL fica vazio/igual à origem e nada muda.
const raw = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

export const API_BASE: string = raw;

export function apiUrl(path: string): string {
    if (!path.startsWith("/")) return path;
    return API_BASE ? `${API_BASE}${path}` : path;
}

/** URLs de mídia/arquivo vindas da API são relativas (/api/media/...). */
export function resolveAssetUrl(url?: string | null): string {
    if (!url) return "";
    if (url.startsWith("/api/") || url.startsWith("/uploads/")) return apiUrl(url);
    return url;
}

export const socketOptions = {
    path: "/api/socket/io",
    addTrailingSlash: false,
    withCredentials: true,
} as const;

export function socketUrl(): string | undefined {
    return API_BASE && (typeof window === "undefined" || API_BASE !== window.location.origin) ? API_BASE : undefined;
}

let patched = false;
/**
 * Reescreve fetch("/api/...") relativo para a origem da API quando o painel
 * roda em outra origem (Pages), sempre com credentials para o cookie de
 * sessão (host-only em api.*, mesmo site) acompanhar. Instalado na carga do
 * módulo de Providers, antes de qualquer efeito de página.
 */
export function installApiFetchPatch(): void {
    if (patched || typeof window === "undefined" || !API_BASE || API_BASE === window.location.origin) return;
    patched = true;
    const original = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        try {
            const url =
                typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
            const isRelativeApi = url.startsWith("/api/") || url.startsWith("/uploads/");
            const isSameOriginApi =
                url.startsWith(window.location.origin + "/api/") ||
                url.startsWith(window.location.origin + "/uploads/");
            if (isRelativeApi || isSameOriginApi) {
                const path = isRelativeApi ? url : url.slice(window.location.origin.length);
                const nextInit: RequestInit = { credentials: "include", ...(init || {}) };
                if (typeof input === "object" && !(input instanceof URL)) {
                    return original(new Request(apiUrl(path), { ...(input as Request), ...nextInit }));
                }
                return original(apiUrl(path), nextInit);
            }
        } catch {
            // cai para o fetch original
        }
        return original(input as any, init);
    };
}
