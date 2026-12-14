import { describe, expect, it } from "vitest";
import { filterOnboardingPlans, onboardingInfrastructure, onboardingSchema } from "@/lib/onboarding";

describe("onboarding cliente normal x revenda", () => {
    it("cliente normal conclui sem Supabase e sem MinIO", () => {
        const parsed = onboardingSchema.safeParse({
            customerType: "DIRECT",
            planCode: "starter",
            domain: "hub.wootech.com.br",
            supabaseUrl: "",
            minioUrl: "",
        });
        expect(parsed.success).toBe(true);
        expect(onboardingInfrastructure("DIRECT")).toBe("WOOTECH");
    });

    it("servidor recusa URLs de infraestrutura para cliente normal", () => {
        const parsed = onboardingSchema.safeParse({
            customerType: "DIRECT",
            planCode: "starter",
            supabaseUrl: "https://projeto.supabase.co",
            minioUrl: "https://storage.empresa.com.br",
        });
        expect(parsed.success).toBe(false);
        if (!parsed.success) {
            expect(parsed.error.issues.map((issue) => issue.path[0])).toEqual(["supabaseUrl", "minioUrl"]);
            expect(parsed.error.issues[0].message).toContain("infraestrutura e suporte WooTech");
        }
    });

    it("revenda mantém Supabase e MinIO próprios", () => {
        const parsed = onboardingSchema.safeParse({
            customerType: "RESELLER",
            planCode: "white-label",
            domain: "hub.empresa.com.br",
            supabaseUrl: "https://projeto.supabase.co",
            minioUrl: "https://storage.empresa.com.br",
        });
        expect(parsed.success).toBe(true);
        expect(onboardingInfrastructure("RESELLER")).toBe("RESELLER");
    });

    it("cliente normal vê Starter/Pro/Enterprise e nunca plano interno ou white-label", () => {
        const plans = [
            { code: "enterprise-300", name: "Enterprise", status: "ACTIVE", commercialMode: "DIRECT", sort: 30 },
            { code: "starter-2", name: "Starter", status: "ACTIVE", commercialMode: "DIRECT", sort: 10 },
            { code: "pro-100", name: "Pro", status: "ACTIVE", commercialMode: null, sort: 20 },
            { code: "teste-interno", name: "Teste Interno", status: "ACTIVE", commercialMode: "DIRECT", sort: 0 },
            { code: "white-label", name: "White Label", status: "ACTIVE", commercialMode: "WHITE_LABEL", sort: 5 },
            { code: "starter-antigo", name: "Starter Antigo", status: "ARCHIVED", commercialMode: "DIRECT", sort: 1 },
        ];
        expect(filterOnboardingPlans(plans, "DIRECT").map((p) => p.code)).toEqual([
            "starter-2",
            "pro-100",
            "enterprise-300",
        ]);
    });

    it("revenda vê somente planos globais de revenda/white-label quando existirem", () => {
        const plans = [
            { code: "starter-2", name: "Starter", status: "ACTIVE", commercialMode: "DIRECT" },
            { code: "white-label", name: "White Label", status: "ACTIVE", commercialMode: "WHITE_LABEL" },
            { code: "revenda-global", name: "Revenda", status: "ACTIVE", commercialMode: "RESELLER" },
            { code: "revenda-outra", name: "Revenda Outra", status: "ACTIVE", commercialMode: "RESELLER", resellerId: "outra" },
            { code: "teste-interno", name: "Teste Interno", status: "ACTIVE", commercialMode: "WHITE_LABEL" },
        ];
        expect(filterOnboardingPlans(plans, "RESELLER").map((p) => p.code)).toEqual([
            "white-label",
            "revenda-global",
        ]);
        expect(filterOnboardingPlans(plans.slice(0, 1), "RESELLER")).toEqual([]);
    });

    it("revenda recebe erro em português para URL inválida", () => {
        const parsed = onboardingSchema.safeParse({
            customerType: "RESELLER",
            planCode: "white-label",
            supabaseUrl: "nao-e-url",
        });
        expect(parsed.success).toBe(false);
        if (!parsed.success) expect(parsed.error.issues[0].message).toContain("URL válida do Supabase");
    });
});
