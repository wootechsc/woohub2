import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedUser } from "@/lib/api-auth";

// Nome/marca resolvidos para o painel (systemConfig + white-label da
// revenda). Antes o layout do dashboard resolvia isso no servidor com
// Prisma; com o front estático no Pages, vem desta rota. Aditiva.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
    const user = await getAuthenticatedUser(request);
    if (!user) {
        return NextResponse.json(
            { status: false, message: "Unauthorized", error: "Unauthorized" },
            { status: 401 }
        );
    }

    let appName = "WOOTECH";
    let registrationEnabled = true;
    try {
        // @ts-ignore systemConfig existe no schema gerado
        const config = await prisma.systemConfig.findUnique({ where: { id: "default" } });
        appName = config?.appName || appName;
        registrationEnabled = config?.enableRegistration ?? registrationEnabled;
    } catch {
        // padrões
    }

    try {
        if (user.role === "SUPER_ADMIN" || user.role === "SUPERADMIN") {
            const reseller = await prisma.reseller.findFirst({
                where: { ownerId: user.id },
                include: { branding: true },
            });
            if (reseller?.branding?.name) appName = reseller.branding.name;
        } else if (user.role !== "MEGA_ADMIN") {
            const membership = await prisma.tenantMember.findFirst({
                where: { userId: user.id },
                include: { tenant: { include: { reseller: { include: { branding: true } } } } },
            });
            if (membership?.tenant?.reseller?.branding?.name) {
                appName = membership.tenant.reseller.branding.name;
            }
        }
    } catch {
        // mantém nome do sistema
    }

    return NextResponse.json({ status: true, data: { appName, registrationEnabled } });
}
