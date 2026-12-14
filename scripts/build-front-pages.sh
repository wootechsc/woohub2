#!/usr/bin/env bash
# Build do painel estático para Cloudflare Pages (hub.wootech.com.br).
# A API continua na VPS (api.wootech.com.br): as rotas src/app/api e o
# proxy (auth/rate-limit) são do back e saem temporariamente do build,
# restaurados ao final mesmo em erro. Nenhum segredo entra no front:
# só NEXT_PUBLIC_* públicas.
set -euo pipefail
cd "$(dirname "$0")/.."

export WOOHUB_STATIC_EXPORT=1
export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-https://api.wootech.com.br}"
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-https://hub.wootech.com.br}"
export NEXT_PUBLIC_APP_NAME="${NEXT_PUBLIC_APP_NAME:-WOOTECH}"

STASH=".front-build-stash"; mkdir -p "$STASH"
restore() {
  [ -d "$STASH/api" ] && mv "$STASH/api" src/app/api
  [ -f "$STASH/proxy.ts" ] && mv "$STASH/proxy.ts" src/proxy.ts
  rmdir "$STASH" 2>/dev/null || true
}
trap restore EXIT

mv src/app/api "$STASH/api"
mv src/proxy.ts "$STASH/proxy.ts"

rm -rf out
npx next build --webpack

# SPA/dynamic rewrites + headers de segurança/cache no Pages.
cat > out/_redirects <<'EOF'
/dashboard/sessions/* /dashboard/sessions/_ 200
/dashboard/chat/* /dashboard/chat/_ 200
/dashboard/mega-admin/resellers/* /dashboard/mega-admin/resellers/_ 200
EOF
cat > out/_headers <<'EOF'
/_next/static/*
  Cache-Control: public, max-age=31536000, immutable
/*
  ! Access-Control-Allow-Origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(self)
  Content-Security-Policy: default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob: https:; font-src 'self' data: https:; style-src 'self' 'unsafe-inline' https:; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; connect-src 'self' https: wss:
EOF
cat > out/version.json <<EOF
{"app":"woohub-front","version":"$(node -p "require('./package.json').version")","api":"$NEXT_PUBLIC_API_URL","built_at":"$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
EOF
echo "front Pages em out/ ($(find out -type f | wc -l) arquivos, $(du -sh out | cut -f1))"
