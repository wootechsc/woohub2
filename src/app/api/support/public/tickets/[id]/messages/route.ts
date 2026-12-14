import { NextResponse, NextRequest } from "next/server";
import { getSupportTicket, postClientMessage, verifyTicketAccess } from "@/lib/support";

export const dynamic = "force-dynamic";

// Cliente público acompanha/responde o chamado com o token do chamado.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    if (!verifyTicketAccess(id, request.nextUrl.searchParams.get("token"))) {
        return NextResponse.json({ status: false, message: "Chamado não encontrado." }, { status: 404 });
    }
    return NextResponse.json({ status: true, data: await getSupportTicket(id) });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    if (!verifyTicketAccess(id, typeof body.token === "string" ? body.token : null)) {
        return NextResponse.json({ status: false, message: "Chamado não encontrado." }, { status: 404 });
    }
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ status: false, message: "Escreva sua mensagem." }, { status: 400 });
    return NextResponse.json({ status: true, data: await postClientMessage(id, message.slice(0, 4000)) });
}
