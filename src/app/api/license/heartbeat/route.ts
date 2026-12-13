import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeInstallation, sanitizedHeartbeat } from "@/lib/installation";

export async function POST(request: NextRequest) {
  const payload = sanitizedHeartbeat(await request.json().catch(() => ({})));
  const now = new Date();

  const installation = await authorizeInstallation(request);
  if (installation) {
    const licenseValid = installation.license.status === "ACTIVE" && (!installation.license.expiresAt || installation.license.expiresAt > now);
    await prisma.installation.update({
      where: { id: installation.id },
      data: { lastContactAt: now, lastHeartbeatAt: now, reportedInstances: payload.instances, reportedConnected: payload.connected, reportedState: payload.state, reportedVersion: payload.version },
    });
    return NextResponse.json({ status: true, data: {
      license: licenseValid ? "ACTIVE" : installation.license.status,
      expiresAt: installation.license.expiresAt,
      maxInstances: installation.license.maxInstances,
      reportedInstances: payload.instances,
      overLimit: payload.instances > installation.license.maxInstances,
      grace: false,
    } });
  }

  // Autohospedado gerado no painel: heartbeat autenticado pela própria
  // licença. Só metadados (uso/versão); conversa nunca sai da VPS do cliente.
  const licenseKey = request.headers.get("x-woohub-license-key")?.trim();
  if (licenseKey) {
    const license = await prisma.license.findUnique({ where: { licenseKey } });
    if (!license) return NextResponse.json({ status: false, code: "license_unauthorized" }, { status: 401 });
    const sh: any = (license.metadata as any)?.selfHost ?? {};
    const overLimit = payload.instances > license.maxInstances;
    await prisma.license.update({
      where: { id: license.id },
      data: {
        lastValidatedAt: now,
        metadata: { selfHost: { ...sh, reportedInstances: payload.instances,
          reportedConnected: payload.connected, reportedVersion: payload.version,
          lastHeartbeatAt: now.toISOString(), overLimit } },
      },
    });
    const licenseValid = license.status === "ACTIVE" && (!license.expiresAt || license.expiresAt > now);
    return NextResponse.json({ status: true, data: {
      license: licenseValid ? "ACTIVE" : license.status,
      expiresAt: license.expiresAt, maxInstances: license.maxInstances,
      reportedInstances: payload.instances, overLimit, grace: false,
    } });
  }

  return NextResponse.json({ status: false, code: "installation_unauthorized" }, { status: 401 });
}
