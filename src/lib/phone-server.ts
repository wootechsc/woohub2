// Parte servidor de phone.ts (Prisma) — separada para o painel estático
// (Pages) não arrastar @prisma/client para o bundle do navegador.
import { getBrazilianPhoneVariants, toPhoneJid } from "./phone";

/**
 * Resolves the true WhatsApp network JID for a phone number.
 * Especially critical in Brazil where older accounts are registered in WhatsApp's
 * routing servers without the 9th digit (55 + DDD + 8 digits), while newer accounts
 * are registered with the 9th digit (55 + DDD + 9 + 8 digits).
 *
 * Resolution strategy:
 * 1. Checks local Contact table for existing synchronized contact JID.
 * 2. Checks local Message table for existing conversation remoteJid.
 * 3. Queries WhatsApp servers in real-time via socket.onWhatsApp if available.
 * 4. Fallback: for DDD >= 31, prefers without9 (standard legacy Brazilian WhatsApp routing).
 */
export async function resolveWhatsAppJid(
    targetJid: string,
    options?: {
        sessionId?: string;
        sessionPk?: string;
        socket?: any;
    }
): Promise<string> {
    if (!targetJid) return "";
    const clean = targetJid.trim();
    if (clean.endsWith("@g.us") || clean.endsWith("@newsletter") || clean.endsWith("@lid") || clean.endsWith("@broadcast")) {
        return clean;
    }

    const variants = getBrazilianPhoneVariants(clean);
    if (!variants) {
        return toPhoneJid(clean) || clean;
    }

    const { jidWith9, jidWithout9 } = variants;

    // 1. Check local DB (Contact table)
    try {
        const { prisma } = await import("./prisma");
        const sessionFilter = options?.sessionPk
            ? { sessionId: options.sessionPk }
            : options?.sessionId
            ? { session: { sessionId: options.sessionId } }
            : {};

        const contact = await prisma.contact.findFirst({
            where: {
                ...sessionFilter,
                OR: [
                    { jid: jidWithout9 },
                    { jid: jidWith9 },
                    { remoteJidAlt: jidWithout9 },
                    { remoteJidAlt: jidWith9 },
                ]
            },
            select: { jid: true, remoteJidAlt: true }
        });

        if (contact) {
            if (contact.jid === jidWithout9 || contact.remoteJidAlt === jidWithout9) {
                return jidWithout9;
            }
            if (contact.jid === jidWith9 || contact.remoteJidAlt === jidWith9) {
                return jidWith9;
            }
        }

        // Check recent messages
        const recentMsg = await prisma.message.findFirst({
            where: {
                remoteJid: { in: [jidWithout9, jidWith9] }
            },
            select: { remoteJid: true }
        });
        if (recentMsg?.remoteJid) {
            return recentMsg.remoteJid;
        }
    } catch {
        // DB check is non-fatal
    }

    // 2. Query WhatsApp server via socket.onWhatsApp
    const socket = options?.socket;
    if (socket && typeof socket.onWhatsApp === "function") {
        try {
            const results = await socket.onWhatsApp(jidWithout9, jidWith9);
            if (Array.isArray(results) && results.length > 0) {
                const found = results.find(r => r && r.exists && r.jid);
                if (found?.jid) {
                    return found.jid;
                }
            }
        } catch {
            // onWhatsApp check is non-fatal
        }
    }

    // 3. Fallback: for Brazilian DDD >= 31, WhatsApp legacy routing uses without 9
    return jidWithout9;
}
