import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Fila da equipe: chamados escalados primeiro, em tempo real (polling da tela).
export async function GET(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user || (!user.isMegaAdmin && user.role !== "SUPERADMIN")) {
        return NextResponse.json({ status: false, message: "Acesso restrito à equipe." }, { status: 403 });
    }
    const tickets = await prisma.supportTicket.findMany({
        where: { status: { in: ["ESCALATED", "ANSWERED", "AGENT"] } },
        orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
        take: 100,
        include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    return NextResponse.json({ status: true, data: tickets });
}
