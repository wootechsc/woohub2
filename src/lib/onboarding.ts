import { z } from "zod";

export const onboardingSchema = z.object({
    customerType: z.enum(["DIRECT", "RESELLER"]),
    planCode: z.string().trim().min(1).max(64),
    domain: z.string().trim().max(253).optional().or(z.literal("")),
    supabaseUrl: z.string().trim().url("Informe um endereço válido para os dados dos seus clientes").optional().or(z.literal("")),
    minioUrl: z.string().trim().url("Informe um endereço válido para os arquivos dos seus clientes").optional().or(z.literal("")),
}).superRefine((data, ctx) => {
    if (data.customerType !== "DIRECT") return;
    const message = "Este campo é apenas para revenda com marca própria";
    if (data.supabaseUrl) ctx.addIssue({ code: "custom", path: ["supabaseUrl"], message });
    if (data.minioUrl) ctx.addIssue({ code: "custom", path: ["minioUrl"], message });
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export function onboardingInfrastructure(customerType: OnboardingInput["customerType"]) {
    return customerType === "DIRECT" ? "WOOTECH" : "RESELLER";
}

export type OnboardingPlan = {
    code: string;
    name?: string | null;
    status?: string | null;
    commercialMode?: string | null;
    resellerId?: string | null;
    sort?: number | null;
    priceCents?: number | null;
};

const INTERNAL_PLAN = /(^|[-_\s])(teste-interno|interno|internal|qa)([-_\s]|$)/i;

/**
 * Catálogo do onboarding por tipo de operação.
 *
 * Cliente normal vê os planos comerciais WooTech (Starter/Pro/Enterprise,
 * mensal e anual). Planos legados sem commercialMode são comerciais diretos.
 * Revenda vê somente planos globais de revenda/white-label quando existirem.
 * Plano interno, arquivado ou pertencente a outra revenda nunca aparece.
 */
export function filterOnboardingPlans<T extends OnboardingPlan>(
    plans: T[],
    customerType: OnboardingInput["customerType"],
): T[] {
    return plans
        .filter((plan) => {
            if (plan.status && plan.status !== "ACTIVE") return false;
            if (plan.resellerId) return false;
            if (INTERNAL_PLAN.test(`${plan.code} ${plan.name ?? ""}`)) return false;
            const mode = (plan.commercialMode || "DIRECT").toUpperCase();
            return customerType === "RESELLER"
                ? mode === "WHITE_LABEL" || mode === "RESELLER"
                : mode === "DIRECT";
        })
        .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || (a.priceCents ?? 0) - (b.priceCents ?? 0));
}

export function onboardingPlanModes(customerType: OnboardingInput["customerType"]) {
    return customerType === "RESELLER" ? ["WHITE_LABEL", "RESELLER"] as const : ["DIRECT"] as const;
}
