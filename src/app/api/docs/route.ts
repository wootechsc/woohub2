import { NextResponse } from "next/server";

/**
 * A documentação pública vive no painel (hub.wootech.com.br/docs).
 * Antes esta rota gerava o spec em runtime e respondia 500 em produção
 * (pentest 2026-12-14, item 3); agora redireciona, como /docs e /swagger.
 */
export async function GET() {
  const panel = (process.env.PANEL_URL || "https://hub.wootech.com.br").replace(/\/$/, "");
  return NextResponse.redirect(`${panel}/docs`, 302);
}
