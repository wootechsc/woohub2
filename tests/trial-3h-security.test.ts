import { describe, expect, it } from "vitest";
import {
    SECURITY_HEADERS,
    corsAllowedOrigin,
    isKnownAuthPath,
    sanitizeCallbackUrl,
} from "@/lib/security/http-security";
import {
    TRIAL_3H_MS,
    newTrial3h,
    readTrial3h,
    trialExpiredAllowsPath,
    trialInfo,
    trialState,
} from "@/lib/trial";

describe("conta teste de 3 horas", () => {
    const start = new Date("2026-12-14T18:00:00.000Z");

    it("nasce com prazo de 3h e sem plano selecionado", () => {
        const trial = newTrial3h(start);
        expect(new Date(trial.endsAt).getTime() - start.getTime()).toBe(TRIAL_3H_MS);
        expect(trial.planSelectedAt).toBeNull();
        expect(trialState(trial, false, new Date(start.getTime() + 60_000))).toBe("active");
    });

    it("expira sem plano e bloqueia; selecionar plano libera", () => {
        const trial = newTrial3h(start);
        const after = new Date(start.getTime() + TRIAL_3H_MS + 1);
        expect(trialState(trial, false, after)).toBe("expired");
        expect(trialState({ ...trial, planSelectedAt: after.toISOString() }, false, after)).toBe("plan_selected");
        expect(trialState(trial, true, after)).toBe("plan_selected");
    });

    it("conta existente sem marcador nunca é afetada", () => {
        expect(readTrial3h(null)).toBeNull();
        expect(readTrial3h({ onboarding: { completed: true } })).toBeNull();
        expect(trialState(null, false)).toBe("none");
        expect(trialInfo(null, false)).toBeNull();
    });

    it("lê o marcador salvo em features e informa contagem", () => {
        const trial = newTrial3h(start);
        const read = readTrial3h({ trial3h: trial });
        expect(read?.endsAt).toBe(trial.endsAt);
        const info = trialInfo(read, false, new Date(start.getTime() + 3_600_000));
        expect(info?.state).toBe("active");
        expect(info?.remainingMs).toBe(2 * 3_600_000);
    });

    it("expirado ainda acessa selecionar plano/pagar, mas não a API", () => {
        expect(trialExpiredAllowsPath("/api/onboarding")).toBe(true);
        expect(trialExpiredAllowsPath("/api/plans")).toBe(true);
        expect(trialExpiredAllowsPath("/api/sessions")).toBe(false);
        expect(trialExpiredAllowsPath("/api/v1/instances")).toBe(false);
    });
});

describe("pentest 2026-12-14: headers/CORS/callbackUrl/erro", () => {
    it("headers de segurança completos", () => {
        expect(SECURITY_HEADERS["Strict-Transport-Security"]).toContain("max-age=31536000");
        expect(SECURITY_HEADERS["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
        expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
        expect(SECURITY_HEADERS["Permissions-Policy"]).toContain("camera=()");
        expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
    });

    it("CORS só para allowlist", () => {
        expect(corsAllowedOrigin("https://hub.wootech.com.br")).toBe("https://hub.wootech.com.br");
        expect(corsAllowedOrigin("https://evil.example.com")).toBeNull();
        expect(corsAllowedOrigin("null")).toBeNull();
        expect(corsAllowedOrigin(null)).toBeNull();
    });

    it("callbackUrl externo não vira open redirect", () => {
        expect(sanitizeCallbackUrl("https://evil.example.com/")).toBe("/dashboard");
        expect(sanitizeCallbackUrl("//evil.example.com")).toBe("/dashboard");
        expect(sanitizeCallbackUrl("javascript:alert(1)")).toBe("/dashboard");
        expect(sanitizeCallbackUrl("/onboarding")).toBe("/onboarding");
        expect(sanitizeCallbackUrl("https://hub.wootech.com.br/dashboard")).toBe(
            "https://hub.wootech.com.br/dashboard",
        );
        expect(sanitizeCallbackUrl(null)).toBe("/dashboard");
    });

    it("ação inexistente do NextAuth é detectada p/ erro padronizado", () => {
        expect(isKnownAuthPath("/api/auth/login")).toBe(false);
        expect(isKnownAuthPath("/api/auth/me")).toBe(false);
        expect(isKnownAuthPath("/api/auth/callback/credentials")).toBe(true);
        expect(isKnownAuthPath("/api/auth/register")).toBe(true);
        expect(isKnownAuthPath("/api/sessions")).toBe(true);
    });
});
