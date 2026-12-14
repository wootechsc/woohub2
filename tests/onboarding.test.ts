import { describe, expect, it } from "vitest";
import { onboardingInfrastructure, onboardingSchema } from "@/lib/onboarding";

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
