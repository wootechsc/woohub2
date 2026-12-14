import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { getSupportTicket, postClientMessage } from "@/lib/support";

export const dynamic = "force-dynamic";

async function ownedTicket(userId: string, tenantId: string | null, isMegaAdmin: boolean, id: string) {
    const ticket = await prisma.supportTicket.findUnique({ where: { id }, select: { userId: true, tenantId: true } });
    if (!ticket) return false;
    return isMegaAdmin || ticket.userId === userId || (!!tenantId && ticket.tenantId === tenantId);
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Entre na sua conta." }, { status: 401 });
    const { id } = await params;
    if (!(await ownedTicket(user.id, user.tenantId, user.isMegaAdmin, id))) {
        return NextResponse.json({ status: false, message: "Chamado não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ status: true, data: await getSupportTicket(id) });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Entre na sua conta." }, { status: 401 });
    const { id } = await params;
    if (!(await ownedTicket(user.id, user.tenantId, user.isMegaAdmin, id))) {
        return NextResponse.json({ status: false, message: "Chamado não encontrado." }, { status: 404 });
    }
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ status: false, message: "Escreva sua mensagem." }, { status: 400 });
    return NextResponse.json({ status: true, data: await postClientMessage(id, message.slice(0, 4000)) });
}
