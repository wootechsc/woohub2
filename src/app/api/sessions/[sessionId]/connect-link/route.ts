import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { sendConnectLink } from "@/lib/instance-notify";

export const dynamic = "force-dynamic";

// POST: gera link de conexão do cliente e envia por e-mail e/ou WhatsApp.
// Body: { clientEmail?, clientPhone?, channels?: ["email","whatsapp"] }
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string }> },
) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Entre na sua conta para continuar." }, { status: 401 });
        }
        const { sessionId } = await params;
        if (!(await canAccessSession(user.id, user.role, sessionId))) {
            return NextResponse.json({ status: false, message: "Você não tem acesso a esta instância." }, { status: 403 });
        }
        const body = await request.json().catch(() => ({}));
        const clientEmail = typeof body.clientEmail === "string" && body.clientEmail.includes("@")
            ? body.clientEmail.trim().toLowerCase()
            : body.clientEmail === null ? null : undefined;
        const clientPhone = typeof body.clientPhone === "string"
            ? body.clientPhone.replace(/\D/g, "") || null
            : body.clientPhone === null ? null : undefined;
        const channels = Array.isArray(body.channels)
            ? body.channels.filter((c: unknown) => c === "email" || c === "whatsapp")
            : undefined;

        const result = await sendConnectLink(sessionId, { clientEmail, clientPhone, channels });
        const sentAny = result.email.sent || result.whatsapp.sent;
        return NextResponse.json({
            status: true,
            message: sentAny
                ? "Link de conexão enviado ao cliente."
                : "Link gerado, mas nenhum canal entregou — confira e-mail/telefone e tente de novo.",
            data: result,
        });
    } catch (error) {
        console.error("Connect link error:", error);
        return NextResponse.json({ status: false, message: "Não foi possível gerar o link de conexão." }, { status: 500 });
    }
}
