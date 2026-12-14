// Link de conexão do cliente + alerta de instância desconectada.
// Envio por e-mail (Resend) e WhatsApp (instância conectada da empresa ou do
// suporte). Cada canal reporta sent/reason — nunca finge entrega.
import { prisma } from "./prisma";
import { logger } from "./logger";
import {
    connectLinkUrl,
    createConnectToken,
    mergeConnectConfig,
    readConnectConfig,
} from "./connect-link";
import { buildConnectLinkEmail, buildDisconnectAlertEmail, sendEmail } from "./email";

export interface ChannelResult {
    sent: boolean;
    reason?: string;
    via?: string;
}

const DISCONNECT_ALERT_COOLDOWN_MS = 6 * 60 * 60 * 1000;

/** Gera (ou renova) o link do cliente e grava contato/versão na instância. */
export async function issueConnectLink(
    sessionId: string,
    input: { clientEmail?: string | null; clientPhone?: string | null; rotate?: boolean } = {},
): Promise<{ link: string; clientEmail: string | null; clientPhone: string | null }> {
    const session = await prisma.session.findUnique({ where: { sessionId } });
    if (!session) throw new Error("Instância não encontrada");
    const current = readConnectConfig(session.config);
    const version = input.rotate === false && current.version > 0 ? current.version : current.version + 1;
    const clientEmail = input.clientEmail !== undefined ? input.clientEmail : (current.clientEmail ?? null);
    const clientPhone = input.clientPhone !== undefined ? input.clientPhone : (current.clientPhone ?? null);
    await prisma.session.update({
        where: { sessionId },
        data: {
            config: mergeConnectConfig(session.config, {
                version,
                clientEmail,
                clientPhone,
                createdAt: new Date().toISOString(),
            }) as object,
        },
    });
    return { link: connectLinkUrl(createConnectToken(sessionId, version)), clientEmail, clientPhone };
}

async function sendWhatsApp(input: {
    phone: string;
    text: string;
    tenantId?: string | null;
    excludeSessionId: string;
}): Promise<ChannelResult> {
    try {
        const { waManager } = await import("@/modules/whatsapp/manager");
        return await waManager.sendTextFromConnected(input);
    } catch (error) {
        return { sent: false, reason: error instanceof Error ? error.message : "falha WhatsApp" };
    }
}

/** Envia o link de conexão por e-mail e/ou WhatsApp. */
export async function sendConnectLink(
    sessionId: string,
    input: { clientEmail?: string | null; clientPhone?: string | null; channels?: Array<"email" | "whatsapp"> } = {},
): Promise<{ link: string; email: ChannelResult; whatsapp: ChannelResult }> {
    const session = await prisma.session.findUnique({ where: { sessionId } });
    if (!session) throw new Error("Instância não encontrada");
    const { link, clientEmail, clientPhone } = await issueConnectLink(sessionId, input);
    const channels = input.channels?.length ? input.channels : (["email", "whatsapp"] as const);

    let email: ChannelResult = { sent: false, reason: "canal não solicitado" };
    if (channels.includes("email")) {
        email = clientEmail
            ? await sendEmail({ to: clientEmail, ...buildConnectLinkEmail({ instanceName: session.name, link }) })
            : { sent: false, reason: "e-mail do cliente não informado" };
    }

    let whatsapp: ChannelResult = { sent: false, reason: "canal não solicitado" };
    if (channels.includes("whatsapp")) {
        const phone = clientPhone || session.linkedPhone;
        whatsapp = phone
            ? await sendWhatsApp({
                  phone,
                  tenantId: session.tenantId,
                  excludeSessionId: sessionId,
                  text: `Olá! Sua instância de WhatsApp "${session.name}" está pronta para conectar.\n\nAbra o link e escaneie o QR Code com o WhatsApp do número que vai conectar (Configurações > Aparelhos conectados > Conectar aparelho). Não precisa entrar em painel:\n${link}\n\nSe o QR expirar, toque em "Gerar novo QR Code" na página. Suporte 24h: https://hub.wootech.com.br/suporte`,
              })
            : { sent: false, reason: "telefone do cliente não informado" };
    }
    return { link, email, whatsapp };
}

/**
 * Alerta de desconexão (e-mail + WhatsApp + notificação no painel), com
 * cooldown de 6h por instância para não spammar em queda/reconexão.
 * Chamado quando a instância cai de forma definitiva (logout, auto-stop,
 * número divergente). Retorna null quando suprimido pelo cooldown.
 */
export async function alertInstanceDisconnected(
    sessionId: string,
    reason: string,
): Promise<{ email: ChannelResult; whatsapp: ChannelResult } | null> {
    try {
        const session = await prisma.session.findUnique({
            where: { sessionId },
            include: { user: { select: { id: true, email: true } } },
        });
        if (!session) return null;
        const cfg = readConnectConfig(session.config);
        const last = cfg.lastDisconnectAlertAt ? Date.parse(cfg.lastDisconnectAlertAt) : 0;
        if (last && Date.now() - last < DISCONNECT_ALERT_COOLDOWN_MS) return null;

        const { link } = await issueConnectLink(sessionId, { rotate: false });
        const fresh = await prisma.session.findUnique({ where: { sessionId }, select: { config: true } });
        await prisma.session.update({
            where: { sessionId },
            data: {
                config: mergeConnectConfig(fresh?.config, {
                    lastDisconnectAlertAt: new Date().toISOString(),
                }) as object,
            },
        });

        const recipients = [...new Set([cfg.clientEmail, session.user?.email].filter(Boolean) as string[])];
        const email: ChannelResult = recipients.length
            ? await sendEmail({
                  to: recipients,
                  ...buildDisconnectAlertEmail({ instanceName: session.name, link, reason }),
              })
            : { sent: false, reason: "sem e-mail cadastrado" };

        const phone = cfg.clientPhone || session.linkedPhone;
        const whatsapp: ChannelResult = phone
            ? await sendWhatsApp({
                  phone,
                  tenantId: session.tenantId,
                  excludeSessionId: sessionId,
                  text: `⚠️ Atenção: sua instância de WhatsApp "${session.name}" desconectou (${reason}).\n\nPara reconectar, abra o link e escaneie o QR Code novamente — sem entrar no painel:\n${link}\n\nSuporte 24h: https://hub.wootech.com.br/suporte`,
              })
            : { sent: false, reason: "sem telefone cadastrado" };

        if (session.user?.id) {
            await prisma.notification
                .create({
                    data: {
                        userId: session.user.id,
                        title: `WhatsApp desconectado — ${session.name}`,
                        message: `A instância "${session.name}" desconectou (${reason}). Link de reconexão enviado ao cliente.`,
                        type: "WARNING",
                        href: `/dashboard/sessions/${sessionId}`,
                    },
                })
                .catch(() => undefined);
        }
        logger.warn(
            "InstanceAlert",
            `${sessionId} desconectada (${reason}); e-mail=${email.sent} whatsapp=${whatsapp.sent}`,
        );
        return { email, whatsapp };
    } catch (error) {
        logger.warn("InstanceAlert", `Falha ao alertar desconexão de ${sessionId}:`, error);
        return null;
    }
}

/** Reconectou: libera novo alerta futuro. */
export async function clearDisconnectAlert(sessionId: string): Promise<void> {
    const session = await prisma.session.findUnique({ where: { sessionId }, select: { config: true } });
    if (!session) return;
    if (!readConnectConfig(session.config).lastDisconnectAlertAt) return;
    await prisma.session
        .update({
            where: { sessionId },
            data: { config: mergeConnectConfig(session.config, { lastDisconnectAlertAt: null }) as object },
        })
        .catch(() => undefined);
}
