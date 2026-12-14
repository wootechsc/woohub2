import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { teamReply } from "@/lib/support";

export const dynamic = "force-dynamic";

// Equipe responde/assume/resolve o chamado escalado.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = await getAuthenticatedUser(request);
    if (!user || (!user.isMegaAdmin && user.role !== "SUPERADMIN")) {
        return NextResponse.json({ status: false, message: "Acesso restrito à equipe." }, { status: 403 });
    }
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return NextResponse.json({ status: false, message: "Escreva a resposta." }, { status: 400 });
    const ticket = await teamReply(id, user.id, message.slice(0, 4000), body.resolve === true);
    return NextResponse.json({ status: true, data: ticket });
}
