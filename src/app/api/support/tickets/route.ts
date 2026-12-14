import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { createSupportTicket } from "@/lib/support";

export const dynamic = "force-dynamic";

// Aba de suporte dentro da conta do cliente.
export async function GET(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Entre na sua conta." }, { status: 401 });
    const tickets = await prisma.supportTicket.findMany({
        where: user.isMegaAdmin ? {} : { OR: [{ userId: user.id }, ...(user.tenantId ? [{ tenantId: user.tenantId }] : [])] },
        orderBy: { updatedAt: "desc" },
        take: 50,
        include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return NextResponse.json({ status: true, data: tickets });
}

export async function POST(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Entre na sua conta." }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ status: false, message: "Escreva sua mensagem." }, { status: 400 });
    const ticket = await createSupportTicket({
        tenantId: user.tenantId,
        userId: user.id,
        clientName: user.name,
        clientEmail: user.email,
        message: message.slice(0, 4000),
    });
    return NextResponse.json({ status: true, data: ticket });
}
