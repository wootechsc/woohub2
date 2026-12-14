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

// ── Envio genérico + link de conexão + alerta de desconexão + suporte ──────

export async function sendEmail(
    input: { to: string | string[]; subject: string; text: string; html: string },
    fetchImpl: typeof fetch = fetch,
): Promise<{ sent: boolean; reason?: string; id?: string }> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) return { sent: false, reason: "RESEND_API_KEY não configurada" };
    const to = (Array.isArray(input.to) ? input.to : [input.to]).filter(Boolean);
    if (!to.length) return { sent: false, reason: "sem destinatário" };
    const from = process.env.RESEND_FROM || "WooHub <nao-responda@wootech.com.br>";
    try {
        const response = await fetchImpl("https://api.resend.com/emails", {
            method: "POST",
            headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
            body: JSON.stringify({ from, to, subject: input.subject, text: input.text, html: input.html }),
        });
        if (!response.ok) return { sent: false, reason: `Resend HTTP ${response.status}` };
        const data = (await response.json().catch(() => ({}))) as { id?: string };
        return { sent: true, id: data.id };
    } catch (error) {
        return { sent: false, reason: error instanceof Error ? error.message : "erro de rede" };
    }
}

const esc = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function shell(title: string, bodyHtml: string) {
    return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a"><h1 style="color:#ff5a00;font-size:22px">${esc(title)}</h1>${bodyHtml}<p style="color:#64748b;font-size:13px">Suporte 24 horas: <a href="https://hub.wootech.com.br/suporte">hub.wootech.com.br/suporte</a></p><p>Equipe WooTech</p></div>`;
}

function button(url: string, label: string) {
    return `<p><a href="${esc(url)}" style="display:inline-block;background:#ff5a00;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">${esc(label)}</a></p>`;
}

export function buildConnectLinkEmail(input: { instanceName: string; link: string }) {
    const subject = `Conecte seu WhatsApp — instância ${input.instanceName}`;
    const text = [
        `Olá! Sua instância de WhatsApp "${input.instanceName}" está pronta para conectar.`,
        ``,
        `Abra o link abaixo no computador ou em outro aparelho e escaneie o QR Code com o WhatsApp do número que vai conectar (Configurações > Aparelhos conectados > Conectar aparelho). Você não precisa entrar em nenhum painel.`,
        ``,
        input.link,
        ``,
        `Se o QR Code expirar, toque em "Gerar novo QR Code" na própria página. O link vale por 7 dias.`,
        `Precisa de ajuda? Suporte 24 horas: https://hub.wootech.com.br/suporte`,
        ``,
        `Equipe WooTech`,
    ].join("\n");
    const html = shell(
        "Conecte seu WhatsApp",
        `<p>Sua instância <strong>${esc(input.instanceName)}</strong> está pronta. Abra o link e escaneie o QR Code com o WhatsApp do número que vai conectar (<strong>Configurações &gt; Aparelhos conectados &gt; Conectar aparelho</strong>). Você não precisa entrar em nenhum painel.</p>${button(input.link, "Conectar meu WhatsApp")}<p>Se o QR Code expirar, toque em <strong>Gerar novo QR Code</strong> na própria página. O link vale por 7 dias.</p>`,
    );
    return { subject, text, html };
}

export function buildDisconnectAlertEmail(input: { instanceName: string; link: string; reason: string }) {
    const subject = `⚠️ WhatsApp desconectado — instância ${input.instanceName}`;
    const text = [
        `Atenção: sua instância de WhatsApp "${input.instanceName}" desconectou (${input.reason}).`,
        `Enquanto estiver desconectada, mensagens não são enviadas nem recebidas pela API.`,
        ``,
        `Para reconectar, abra o link e escaneie o QR Code novamente — sem precisar entrar no painel:`,
        input.link,
        ``,
        `Se o QR Code expirar, toque em "Gerar novo QR Code" na página.`,
        `Precisa de ajuda? Suporte 24 horas: https://hub.wootech.com.br/suporte`,
        ``,
        `Equipe WooTech`,
    ].join("\n");
    const html = shell(
        "WhatsApp desconectado",
        `<p>Sua instância <strong>${esc(input.instanceName)}</strong> desconectou (${esc(input.reason)}). Enquanto estiver desconectada, mensagens não são enviadas nem recebidas pela API.</p><p>Para reconectar, abra o link e escaneie o QR Code novamente — sem precisar entrar no painel:</p>${button(input.link, "Reconectar meu WhatsApp")}<p>Se o QR Code expirar, toque em <strong>Gerar novo QR Code</strong> na página.</p>`,
    );
    return { subject, text, html };
}

export function buildSupportEscalationEmail(input: { ticketId: string; clientLabel: string; summary: string }) {
    const queueUrl = "https://hub.wootech.com.br/dashboard/mega-admin/support";
    const subject = `🆘 Suporte escalado — chamado ${input.ticketId.slice(0, 8)} (${input.clientLabel})`;
    const text = [
        `Um chamado de suporte foi escalado para a equipe (agente não resolveu).`,
        ``,
        `Cliente: ${input.clientLabel}`,
        `Resumo: ${input.summary}`,
        ``,
        `Atender agora: ${queueUrl}`,
    ].join("\n");
    const html = shell(
        "Suporte escalado para a equipe",
        `<p>Cliente: <strong>${esc(input.clientLabel)}</strong></p><p>Resumo: ${esc(input.summary)}</p>${button(queueUrl, "Abrir fila de suporte")}`,
    );
    return { subject, text, html };
}
