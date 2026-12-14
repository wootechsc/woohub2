// E-mails transacionais do WooHub via Resend.
// Remetente padrão WooTech; link sempre no domínio próprio (nunca localhost/IP).
// Sem RESEND_API_KEY no ambiente, o envio é ignorado (não quebra o fluxo).

export type ResellerWelcomeInput = {
    name: string;
    email: string;
    temporaryPassword?: string;
    planName: string;
    planPriceCents: number;
    maxInstances: number;
};

const LOGIN_URL = "https://hub.wootech.com.br/auth/login";

export function buildResellerWelcomeEmail(input: ResellerWelcomeInput) {
    const price = (input.planPriceCents / 100).toFixed(2).replace(".", ",");
    const passwordLine = input.temporaryPassword
        ? `Senha temporária: ${input.temporaryPassword}\nPor segurança, troque a senha no primeiro acesso em "Minha conta e senha".\n`
        : `Use a senha definida no cadastro. Para trocar, acesse "Minha conta e senha".\n`;
    const text = [
        `Olá, ${input.name}!`,
        ``,
        `Sua revenda WooHub foi criada e já está ativa no plano ${input.planName} (R$ ${price}/mês, até ${input.maxInstances} instâncias de WhatsApp).`,
        ``,
        `Acesse seu painel pelo link:`,
        LOGIN_URL,
        ``,
        `E-mail de acesso: ${input.email}`,
        passwordLine.trimEnd(),
        ``,
        `No painel de revenda você pode cadastrar seus clientes, conectar números de WhatsApp por QR Code, criar chaves de API e usar o MCP em https://mcp.wootech.com.br/mcp com sua chave.`,
        ``,
        `Bem-vindo à WooTech!`,
        `Equipe WooTech`,
    ].join("\n");
    const passwordHtml = input.temporaryPassword
        ? `<br>Senha temporária: <strong>${input.temporaryPassword}</strong></p><p>Por segurança, troque a senha no primeiro acesso em <strong>Minha conta e senha</strong>.</p>`
        : `</p><p>Use a senha definida no cadastro. Para trocar, acesse <strong>Minha conta e senha</strong>.</p>`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a"><h1 style="color:#ff5a00">Bem-vindo ao WooHub, ${input.name}!</h1><p>Sua revenda foi criada e já está <strong>ativa</strong> no plano <strong>${input.planName} — R$ ${price}/mês</strong> (até ${input.maxInstances} instâncias de WhatsApp).</p><p><a href="${LOGIN_URL}" style="display:inline-block;background:#ff5a00;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Acessar meu painel</a></p><p>E-mail de acesso: <strong>${input.email}</strong>${passwordHtml}<p>No painel você cadastra seus clientes, conecta números por QR Code, cria chaves de API e usa o MCP em https://mcp.wootech.com.br/mcp</p><p>Equipe WooTech</p></div>`;
    return {
        subject: "Bem-vindo ao WooHub — sua revenda está ativa",
        text,
        html,
    };
}

export async function sendResellerWelcomeEmail(
    input: ResellerWelcomeInput,
    fetchImpl: typeof fetch = fetch,
): Promise<{ sent: boolean; reason?: string; id?: string }> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return { sent: false, reason: "RESEND_API_KEY não configurada" };
    const from = process.env.RESEND_FROM || "WooHub <nao-responda@wootech.com.br>";
    const { subject, text, html } = buildResellerWelcomeEmail(input);
    try {
        const response = await fetchImpl("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ from, to: [input.email], subject, text, html }),
        });
        if (!response.ok) return { sent: false, reason: `Resend HTTP ${response.status}` };
        const data = (await response.json().catch(() => ({}))) as { id?: string };
        return { sent: true, id: data.id };
    } catch (error) {
        return { sent: false, reason: error instanceof Error ? error.message : "erro de rede" };
    }
}
