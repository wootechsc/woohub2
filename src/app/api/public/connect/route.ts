import { NextResponse, NextRequest } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { waManager } from "@/modules/whatsapp/manager";
import { readConnectConfig, verifyConnectToken } from "@/lib/connect-link";

export const dynamic = "force-dynamic";

// Página pública do cliente (link assinado): mostra status + QR, sem login.
// GET ?token=  -> status/QR (inicia a instância se estiver parada)
// POST {token, action:"qr"} -> gera um QR novo (reinicia a conexão)

async function resolve(token: string | null) {
    const payload = verifyConnectToken(token);
    if (!payload) return null;
    const session = await prisma.session.findUnique({ where: { sessionId: payload.sid } });
    if (!session) return null;
    if (readConnectConfig(session.config).version !== payload.v) return null; // link revogado
    return session;
}

async function statusPayload(sessionId: string, name: string) {
    const instance = waManager.getInstance(sessionId);
    const connected = instance?.status === "CONNECTED" || !!instance?.socket?.user;
    if (connected) {
        const phone = instance?.linkedPhone || instance?.socket?.user?.id?.split(":")[0]?.split("@")[0] || null;
        return { name, connected: true, status: "CONNECTED", qr: null, phone };
    }
    const liveQr = instance?.qr ?? null;
    if (liveQr) {
        return { name, connected: false, status: instance?.status || "SCAN_QR", qr: await QRCode.toDataURL(liveQr), phone: null };
    }
    const row = await prisma.session.findUnique({ where: { sessionId }, select: { qr: true, status: true } });
    if (row?.qr && row.status === "SCAN_QR") {
        return { name, connected: false, status: row.status, qr: await QRCode.toDataURL(row.qr), phone: null };
    }
    return { name, connected: false, status: row?.status ?? instance?.status ?? "CONNECTING", qr: null, phone: null };
}

export async function GET(request: NextRequest) {
    const session = await resolve(request.nextUrl.searchParams.get("token"));
    if (!session) {
        return NextResponse.json(
            { status: false, message: "Link inválido ou expirado. Peça um novo link ou fale com o suporte 24h." },
            { status: 401 },
        );
    }
    // Cliente abriu o link: garante a instância tentando conectar/gerando QR.
    const instance = waManager.getInstance(session.sessionId);
    if (!instance || (instance.status !== "CONNECTED" && !instance.qr)) {
        void waManager.startSession(session.sessionId).catch(() => undefined);
    }
    return NextResponse.json({ status: true, data: await statusPayload(session.sessionId, session.name) });
}

const qrCooldown = new Map<string, number>();

export async function POST(request: NextRequest) {
    const body = await request.json().catch(() => ({}));
    const session = await resolve(typeof body.token === "string" ? body.token : null);
    if (!session) {
        return NextResponse.json({ status: false, message: "Link inválido ou expirado." }, { status: 401 });
    }
    if (body.action !== "qr") {
        return NextResponse.json({ status: false, message: "Ação inválida." }, { status: 400 });
    }
    const instance = waManager.getInstance(session.sessionId);
    if (instance?.status === "CONNECTED") {
        return NextResponse.json({ status: true, data: await statusPayload(session.sessionId, session.name) });
    }
    const last = qrCooldown.get(session.sessionId) ?? 0;
    if (Date.now() - last < 15_000) {
        return NextResponse.json(
            { status: false, message: "Aguarde alguns segundos para gerar um novo QR Code." },
            { status: 429 },
        );
    }
    qrCooldown.set(session.sessionId, Date.now());
    void waManager.restartSession(session.sessionId).catch(() => undefined);
    return NextResponse.json({
        status: true,
        message: "Gerando um novo QR Code…",
        data: { name: session.name, connected: false, status: "CONNECTING", qr: null, phone: null },
    });
}
