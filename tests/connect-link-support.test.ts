import { describe, expect, it, beforeAll } from "vitest";
import { createConnectToken, verifyConnectToken, readConnectConfig, mergeConnectConfig } from "@/lib/connect-link";
import { ruleBasedReply, shouldEscalate, agentReply } from "@/lib/support-agent";
import { buildConnectLinkEmail, buildDisconnectAlertEmail } from "@/lib/email";

beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret-for-connect-link";
});

describe("link de conexão do cliente", () => {
    it("token válido verifica; adulterado e expirado não", () => {
        const token = createConnectToken("sess-1", 2);
        expect(verifyConnectToken(token)).toMatchObject({ sid: "sess-1", v: 2 });
        expect(verifyConnectToken(token.slice(0, -2) + "xx")).toBeNull();
        expect(verifyConnectToken(createConnectToken("sess-1", 2, -1))).toBeNull();
        expect(verifyConnectToken("lixo")).toBeNull();
    });

    it("versão revogável e contato ficam no config", () => {
        const merged = mergeConnectConfig({ foo: 1 }, { version: 3, clientEmail: "a@b.com" });
        expect(merged.foo).toBe(1);
        expect(readConnectConfig(merged)).toMatchObject({ version: 3, clientEmail: "a@b.com" });
        expect(readConnectConfig(null).version).toBe(0);
    });

    it("e-mails levam link no domínio próprio e instrução de novo QR", () => {
        const link = "https://hub.wootech.com.br/conectar?token=abc";
        const connect = buildConnectLinkEmail({ instanceName: "Comercial", link });
        expect(connect.text).toContain(link);
        expect(connect.text).toContain("Gerar novo QR Code");
        const alert = buildDisconnectAlertEmail({ instanceName: "Comercial", link, reason: "logout" });
        expect(alert.subject).toContain("desconectado");
        expect(alert.html).toContain(link);
    });
});

describe("agente de suporte 24h", () => {
    it("resolve conexão/QR e mostra instância desconectada com link", () => {
        const reply = ruleBasedReply("minha instância desconectou, como reconecto o qr?", {
            instances: [{ name: "Comercial", status: "LOGGED_OUT", connectLink: "https://hub.wootech.com.br/conectar?token=x" }],
        });
        expect(reply?.confident).toBe(true);
        expect(reply?.body).toContain("Comercial");
        expect(reply?.body).toContain("/conectar?token=x");
    });

    it("escala quando pede humano, tema sensível ou não resolveu", () => {
        expect(shouldEscalate("quero falar com um humano", 0, 0)).toBe(true);
        expect(shouldEscalate("quero reembolso", 0, 0)).toBe(true);
        expect(shouldEscalate("não resolveu, continua desconectando", 1, 0)).toBe(true);
        expect(shouldEscalate("como conecto o qr?", 0, 0)).toBe(false);
    });

    it("sem confiança 2x escala para a equipe", async () => {
        const first = await agentReply("xyzzy plugh", { agentTurns: 0, lowConfidenceCount: 0, history: [] });
        expect(first.escalate).toBe(false);
        expect(first.confident).toBe(false);
        const second = await agentReply("xyzzy plugh de novo", { agentTurns: 1, lowConfidenceCount: 1, history: [] });
        expect(second.escalate).toBe(true);
    });
});
