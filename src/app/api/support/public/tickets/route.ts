import { NextResponse, NextRequest } from "next/server";
import { createSupportTicket } from "@/lib/support";

export const dynamic = "force-dynamic";

// Suporte 24h público (hub.wootech.com.br/suporte): sem login, com contato.
export async function POST(request: NextRequest) {
    const body = await request.json().catch(() => ({}));
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const clientEmail = typeof body.clientEmail === "string" && body.clientEmail.includes("@")
        ? body.clientEmail.trim().toLowerCase() : null;
    const clientPhone = typeof body.clientPhone === "string"
        ? body.clientPhone.replace(/\D/g, "") || null : null;
    if (!message) return NextResponse.json({ status: false, message: "Escreva sua mensagem." }, { status: 400 });
    if (!clientEmail && !clientPhone) {
        return NextResponse.json(
            { status: false, message: "Informe e-mail ou WhatsApp para a equipe te responder." },
            { status: 400 },
        );
    }
    const ticket = await createSupportTicket({
        clientName: typeof body.clientName === "string" ? body.clientName.trim().slice(0, 120) : null,
        clientEmail,
        clientPhone,
        message: message.slice(0, 4000),
    });
    return NextResponse.json({ status: true, data: ticket });
}
