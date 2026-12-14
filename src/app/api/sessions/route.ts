import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser, getAccessibleSessions } from "@/lib/api-auth";
import { quotaErrorResponse } from "@/lib/quota";
import { sendConnectLink } from "@/lib/instance-notify";

export const dynamic = 'force-dynamic';

// GET: Fetch sessions (filtered by user role)
export async function GET(request: NextRequest) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Entre na sua conta para continuar.", error: "Entre na sua conta para continuar." }, { status: 401 });
        }

        // Get sessions based on user role
        const sessions = await getAccessibleSessions(user.id, user.role);
        return NextResponse.json({ status: true, message: "Instâncias carregadas.", data: sessions });
    } catch (error) {
        console.error("Get sessions error:", error);
        return NextResponse.json({ status: false, message: "Não foi possível carregar as instâncias.", error: "Não foi possível carregar as instâncias." }, { status: 500 });
    }
}

// POST: Create new session (always for the authenticated user)
export async function POST(request: NextRequest) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Entre na sua conta para continuar.", error: "Entre na sua conta para continuar." }, { status: 401 });
        }

        if (user.tenantRole === "USER" || !user.permissions.has("instances:write")) {
            return NextResponse.json({ status: false, message: "Usuários operacionais não têm permissão para criar instâncias." }, { status: 403 });
        }

        const body = await request.json();
        const { name, sessionId } = body;
        const clientEmail = typeof body.clientEmail === "string" && body.clientEmail.includes("@")
            ? body.clientEmail.trim().toLowerCase() : null;
        const clientPhone = typeof body.clientPhone === "string" && body.clientPhone.replace(/\D/g, "").length >= 10
            ? body.clientPhone.replace(/\D/g, "")
            : typeof body.phone === "string" && body.phone.replace(/\D/g, "").length >= 10
                ? body.phone.replace(/\D/g, "") : null;

        if (!name) {
            return NextResponse.json({ status: false, message: "Informe um nome para a instância.", error: "Informe um nome para a instância." }, { status: 400 });
        }

        // Create session for the authenticated user
        const session = await waManager.createSession(user.id, name, sessionId);
        // Fluxo comercial: criar já prepara o QR Code, sem etapa extra.
        void waManager.startSession(session.sessionId).catch((error) => console.error("Start new session error:", error));
        // Cliente informado: gera o link de conexão e envia por e-mail/WhatsApp,
        // para ele conectar sem entrar no painel.
        let connectLink: Awaited<ReturnType<typeof sendConnectLink>> | null = null;
        if (clientEmail || clientPhone) {
            connectLink = await sendConnectLink(session.sessionId, { clientEmail, clientPhone })
                .catch((error) => { console.error("Connect link send error:", error); return null; });
        }
        return NextResponse.json({
            status: true,
            message: connectLink && (connectLink.email.sent || connectLink.whatsapp.sent)
                ? "Instância criada e link de conexão enviado ao cliente."
                : "Instância criada. Escaneie o QR Code para conectar.",
            data: { ...session, connectLink },
        });
    } catch (error) {
        const quotaError = quotaErrorResponse(error);
        if (quotaError) return quotaError;
        console.error("Create session error:", error);
        return NextResponse.json({ status: false, message: "Não foi possível criar a instância.", error: "Não foi possível criar a instância." }, { status: 500 });
    }
}
