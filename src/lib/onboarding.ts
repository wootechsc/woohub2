import { z } from "zod";

export const onboardingSchema = z.object({
    customerType: z.enum(["DIRECT", "RESELLER"]),
    planCode: z.string().trim().min(1).max(64),
    domain: z.string().trim().max(253).optional().or(z.literal("")),
    supabaseUrl: z.string().trim().url("Informe uma URL válida do Supabase").optional().or(z.literal("")),
    minioUrl: z.string().trim().url("Informe uma URL válida do MinIO").optional().or(z.literal("")),
}).superRefine((data, ctx) => {
    if (data.customerType !== "DIRECT") return;
    const message = "Cliente normal usa infraestrutura e suporte WooTech; Supabase e MinIO são exclusivos para revenda";
    if (data.supabaseUrl) ctx.addIssue({ code: "custom", path: ["supabaseUrl"], message });
    if (data.minioUrl) ctx.addIssue({ code: "custom", path: ["minioUrl"], message });
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

export function onboardingInfrastructure(customerType: OnboardingInput["customerType"]) {
    return customerType === "DIRECT" ? "WOOTECH" : "RESELLER";
}
