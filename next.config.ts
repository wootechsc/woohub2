import type { NextConfig } from "next";
import path from "path";

const isDev = process.env.NODE_ENV === "development";

const staticExport = process.env.WOOHUB_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  // Front estático p/ Cloudflare Pages (hub.wootech.com.br); sem a env,
  // o monolito/API builda exatamente como antes.
  ...(staticExport
    ? {
        output: "export" as const,
        images: { unoptimized: true },
        trailingSlash: false,
        // O export exclui src/app/api (back) e o typecheck completo roda
        // no build do monolito/CI com o Prisma gerado; aqui ele só
        // apontaria para rotas do back fora do front.
        typescript: { ignoreBuildErrors: true },
      }
    : {}),
  devIndicators: false,
  serverExternalPackages: ["sharp", "bcryptjs"],
  turbopack: {
    root: path.resolve(__dirname),
  },
  async headers() {
    return [
      {
        source: "/((?!api|_next/static|_next/image|.*\\.png$).*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "object-src 'none'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data: https:",
              "style-src 'self' 'unsafe-inline' https:",
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
              "connect-src 'self' https: wss:",
            ].join("; "),
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
