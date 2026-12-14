import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { buildDataClientFiles, buildStackFiles, sha256Hex, zipStore } from "@/lib/self-host";

export const dynamic = "force-dynamic";

// Download seguro de uso único (15 min). O token só existe como hash no
// banco; ao baixar, é consumido atomicamente antes de entregar o pacote.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  if (token.length < 20) {
    return NextResponse.json({ status: false, message: "Link de download inválido." }, { status: 400 });
  }
  const hash = sha256Hex(token);
  const license = await prisma.license.findFirst({
    where: { metadata: { path: ["selfHost", "downloadHash"], equals: hash } },
  });
  const sh: any = (license?.metadata as any)?.selfHost;
  if (!license || !sh || sh.downloadUsedAt || new Date(sh.downloadExpiresAt) <= new Date()) {
    return NextResponse.json(
      { status: false, message: "Link expirado ou já usado. Gere a stack de novo no painel." },
      { status: 410 },
    );
  }
  // Consome antes de entregar: segundo clique recebe 410.
  await prisma.license.update({
    where: { id: license.id },
    data: { metadata: { selfHost: { ...sh, downloadUsedAt: new Date().toISOString() } } },
  });
  const ctx = {
    plan: sh.plan, domain: sh.domain, email: license.issuedToEmail,
    company: license.issuedTo, maxInstances: license.maxInstances,
    maxUsers: license.maxUsers, profile: sh.profile,
    licenseKey: license.licenseKey, licenseId: license.id,
    installationId: sh.installationId,
    expiresAt: license.expiresAt ? license.expiresAt.toISOString().slice(0, 10) : "sem expiração",
  };
  const files = sh.mode === "dados-cliente"
    ? buildDataClientFiles({ ...ctx, dbHost: sh.dbHost, dbName: sh.dbName,
        minioEndpoint: sh.minioEndpoint, minioBucket: sh.minioBucket })
    : buildStackFiles(ctx);
  const zip = zipStore(files);
  return new NextResponse(new Uint8Array(zip), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": sh.mode === "dados-cliente" ? 'attachment; filename="woohub-dados-cliente.zip"' : 'attachment; filename="woohub-autohospedado.zip"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
