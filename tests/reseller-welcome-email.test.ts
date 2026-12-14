import { describe, expect, it, vi } from "vitest";
import { buildResellerWelcomeEmail, sendResellerWelcomeEmail } from "@/lib/email";

const input = {
    name: "Paulo",
    email: "contatoinfomapi@gmail.com",
    temporaryPassword: "Temp1234!",
    planName: "Starter",
    planPriceCents: 2850,
    maxInstances: 2,
};

describe("e-mail de boas-vindas da revenda (Resend)", () => {
    it("monta assunto, link do painel e plano básico", () => {
        const email = buildResellerWelcomeEmail(input);
        expect(email.subject).toContain("Bem-vindo ao WooHub");
        expect(email.text).toContain("https://hub.wootech.com.br/auth/login");
        expect(email.text).toContain("R$ 28,50/mês");
        expect(email.text).toContain("contatoinfomapi@gmail.com");
        expect(email.html).toContain("Acessar meu painel");
    });

    it("sem RESEND_API_KEY não envia nem quebra", async () => {
        const prev = process.env.RESEND_API_KEY;
        delete process.env.RESEND_API_KEY;
        const fetchImpl = vi.fn();
        const result = await sendResellerWelcomeEmail(input, fetchImpl as never);
        expect(result.sent).toBe(false);
        expect(fetchImpl).not.toHaveBeenCalled();
        if (prev) process.env.RESEND_API_KEY = prev;
    });

    it("com chave envia pelo Resend com remetente WooTech", async () => {
        process.env.RESEND_API_KEY = "test-key";
        const fetchImpl = vi.fn(async () => ({
            ok: true,
            status: 200,
            json: async () => ({ id: "email-1" }),
        }));
        const result = await sendResellerWelcomeEmail(input, fetchImpl as never);
        expect(result).toEqual({ sent: true, id: "email-1" });
        const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
        const body = JSON.parse(String(init.body));
        expect(body.from).toContain("nao-responda@wootech.com.br");
        expect(body.to).toEqual(["contatoinfomapi@gmail.com"]);
        delete process.env.RESEND_API_KEY;
    });
});
