// Suporte 24h: chamado + agente + escalação para a equipe em tempo real.
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "./prisma";
import { logger } from "./logger";
import { agentReply, type SupportContext } from "./support-agent";
import { issueConnectLink } from "./instance-notify";
import { buildSupportEscalationEmail, sendEmail } from "./email";

// Token de acesso do cliente ao próprio chamado (página pública /suporte).
function signTicket(ticketId: string): string {
    const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
    return createHmac("sha256", secret).update(`woohub-support:${ticketId}`).digest("base64url");
}
export function ticketAccessToken(ticketId: string): string {
    return signTicket(ticketId);
}
export function verifyTicketAccess(ticketId: string, token: string | null | undefined): boolean {
    if (!token) return false;
    const expected = Buffer.from(signTicket(ticketId));
    const given = Buffer.from(token);
    return expected.length === given.length && timingSafeEqual(expected, given);
}

async function clientContext(tenantId?: string | null, userId?: string | null): Promise<SupportContext> {
    if (!tenantId && !userId) return {};
    const sessions = await prisma.session.findMany({
        where: tenantId ? { tenantId } : { userId: userId! },
        select: { sessionId: true, name: true, status: true },
        take: 10,
    }).catch(() => []);
    const instances = await Promise.all(
        sessions.map(async (s) => ({
            name: s.name,
            status: s.status,
            connectLink: s.status !== "CONNECTED"
                ? (await issueConnectLink(s.sessionId, { rotate: false }).catch(() => null))?.link
                : undefined,
        })),
    );
    return { instances };
}

async function notifyTeamEscalation(ticketId: string, clientLabel: string, summary: string, tenantId?: string | null) {
    try {
        const megaAdmins = await prisma.user.findMany({
            where: { role: "MEGA_ADMIN" },
            select: { id: true, email: true },
        }).catch(() => []);
        const teamEmail = process.env.SUPPORT_TEAM_EMAIL;
        const recipients = [...new Set([teamEmail, ...megaAdmins.map((u) => u.email)].filter(Boolean) as string[])];
        if (recipients.length) {
            await sendEmail({ to: recipients, ...buildSupportEscalationEmail({ ticketId, clientLabel, summary }) });
        }
        for (const admin of megaAdmins) {
            await prisma.notification.create({
                data: {
                    userId: admin.id,
                    title: "🆘 Suporte escalado",
                    message: `${clientLabel}: ${summary.slice(0, 180)}`,
                    type: "WARNING",
                    href: "/dashboard/mega-admin/support",
                },
            }).catch(() => undefined);
        }
        const teamPhone = process.env.SUPPORT_TEAM_WHATSAPP;
        if (teamPhone) {
            const { waManager } = await import("@/modules/whatsapp/manager");
            await waManager.sendTextFromConnected({
                phone: teamPhone,
                tenantId: tenantId ?? null,
                text: `🆘 Suporte WooHub escalado\nCliente: ${clientLabel}\n${summary.slice(0, 300)}\nAtender: https://hub.wootech.com.br/dashboard/mega-admin/support`,
            }).catch(() => undefined);
        }
    } catch (error) {
        logger.warn("Support", "Falha ao notificar equipe da escalação:", error);
    }
}

export async function createSupportTicket(input: {
    tenantId?: string | null;
    userId?: string | null;
    clientName?: string | null;
    clientEmail?: string | null;
    clientPhone?: string | null;
    message: string;
}) {
    const ticket = await prisma.supportTicket.create({
        data: {
            tenantId: input.tenantId ?? null,
            userId: input.userId ?? null,
            clientName: input.clientName ?? null,
            clientEmail: input.clientEmail ?? null,
            clientPhone: input.clientPhone ?? null,
            subject: input.message.slice(0, 80),
        },
    });
    await postClientMessage(ticket.id, input.message);
    return getSupportTicket(ticket.id);
}

export async function postClientMessage(ticketId: string, message: string) {
    const ticket = await prisma.supportTicket.findUnique({
        where: { id: ticketId },
        include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!ticket) throw new Error("Chamado não encontrado");
    await prisma.supportMessage.create({ data: { ticketId, author: "CLIENT", body: message } });

    // Equipe já assumiu: agente não atravessa, só registra para a fila.
    if (ticket.status === "ESCALATED" || ticket.status === "ANSWERED") {
        await prisma.supportTicket.update({
            where: { id: ticketId },
            data: { status: "ESCALATED", updatedAt: new Date() },
        });
        return getSupportTicket(ticketId);
    }
    if (ticket.status === "RESOLVED") {
        await prisma.supportTicket.update({
            where: { id: ticketId },
            data: { status: "AGENT", agentTurns: 0, updatedAt: new Date() },
        });
    }

    const lowConfidenceCount = ticket.messages.filter(
        (m) => m.author === "AGENT" && m.body.startsWith("Quero te ajudar certo"),
    ).length;
    const context = await clientContext(ticket.tenantId, ticket.userId);
    context.clientName = ticket.clientName;
    const reply = await agentReply(message, {
        agentTurns: ticket.agentTurns,
        lowConfidenceCount,
        history: ticket.messages,
        context,
    });
    await prisma.supportMessage.create({ data: { ticketId, author: "AGENT", body: reply.body } });
    await prisma.supportTicket.update({
        where: { id: ticketId },
        data: {
            agentTurns: ticket.agentTurns + 1,
            status: reply.escalate ? "ESCALATED" : "AGENT",
            priority: reply.escalate ? "HIGH" : ticket.priority,
            escalatedAt: reply.escalate ? new Date() : ticket.escalatedAt,
            updatedAt: new Date(),
        },
    });
    if (reply.escalate) {
        const label = ticket.clientName || ticket.clientEmail || ticket.clientPhone || "cliente";
        void notifyTeamEscalation(ticketId, label, message, ticket.tenantId);
    }
    return getSupportTicket(ticketId);
}

export async function getSupportTicket(ticketId: string) {
    const ticket = await prisma.supportTicket.findUnique({
        where: { id: ticketId },
        include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!ticket) return null;
    return { ...ticket, accessToken: ticketAccessToken(ticket.id) };
}

export async function teamReply(ticketId: string, teamUserId: string, body: string, resolve = false) {
    await prisma.supportMessage.create({
        data: { ticketId, author: "TEAM", authorId: teamUserId, body },
    });
    await prisma.supportTicket.update({
        where: { id: ticketId },
        data: {
            status: resolve ? "RESOLVED" : "ANSWERED",
            assignedToId: teamUserId,
            updatedAt: new Date(),
        },
    });
    return getSupportTicket(ticketId);
}
