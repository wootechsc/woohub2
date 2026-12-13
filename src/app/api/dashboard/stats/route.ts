import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser, getAccessibleSessions } from "@/lib/api-auth";

// Resumo da home do painel. Nasceu na separação front/back (2026-12-13):
// antes a página /dashboard lia o Prisma direto no servidor; com o painel
// estático no Cloudflare Pages, os mesmos números vêm desta rota.
// Aditiva: nenhum cliente existente depende dela.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user) {
        return NextResponse.json(
            { status: false, message: "Unauthorized", error: "Unauthorized" },
            { status: 401 }
        );
    }

    let sessions: any[] = [];
    try {
        sessions = await getAccessibleSessions(user.id, user.role);
    } catch {
        sessions = [];
    }
    const sessionIds = sessions.map((s) => s.sessionId);
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [contacts, messagesToday, totalMessages] = await Promise.all([
        sessionIds.length
            ? prisma.contact.count({ where: { sessionId: { in: sessionIds } } }).catch(() => 0)
            : Promise.resolve(0),
        sessionIds.length
            ? prisma.message
                  .count({ where: { sessionId: { in: sessionIds }, timestamp: { gte: startOfDay } } })
                  .catch(() => 0)
            : Promise.resolve(0),
        sessionIds.length
            ? prisma.message.count({ where: { sessionId: { in: sessionIds } } }).catch(() => 0)
            : Promise.resolve(0),
    ]);

    return NextResponse.json({
        status: true,
        data: {
            role: user.role,
            totalSessions: sessions.length,
            connectedSessions: sessions.filter((s) => s.status === "CONNECTED").length,
            contacts,
            messagesToday,
            totalMessages,
            sessions: sessions.map((s) => ({
                sessionId: s.sessionId,
                name: s.name,
                status: s.status,
                linkedPhone: s.linkedPhone ?? s.phone ?? null,
            })),
        },
    });
}
