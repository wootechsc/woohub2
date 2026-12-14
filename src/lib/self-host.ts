// Autohospedar / Gerar stack (conceito corrigido por Paulo em 2026-12-13):
// o painel WooTech apenas GERA o pacote; quem hospeda é o cliente, na VPS
// dele. A WooTech guarda só licença, instalação, versão e heartbeat de
// metadados. Conversas e dados ficam no servidor do cliente.
import crypto from "node:crypto";

export const SELF_HOST_PLANS = {
  mensal: { code: "mensal", label: "Mensal", priceCents: 16745, months: 1, periodLabel: "mês" },
  semestral: { code: "semestral", label: "Semestral", priceCents: 85170, months: 6, periodLabel: "semestre" },
  anual: { code: "anual", label: "Anual", priceCents: 149940, months: 12, periodLabel: "ano" },
} as const;
export type SelfHostPlanCode = keyof typeof SELF_HOST_PLANS;
export const SELF_HOST_SETUP_CENTS = 127500; // setup na assinatura; mensalidade 30 dias depois
export const SELF_HOST_VERSION = "1.6.4";

export interface SelfHostInput {
  plan: SelfHostPlanCode;
  domain: string;
  email: string;
  company: string;
  maxInstances: number;
  maxUsers: number;
  profile: "essencial" | "recomendado" | "escala";
}

export function normalizeDomain(raw: string): string | null {
  const d = (raw || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(d)) return null;
  if (d.endsWith(".wootech.com.br") || d === "wootech.com.br") return null; // domínio do cliente, não o nosso
  return d;
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

const PROFILE_LIMITS: Record<SelfHostInput["profile"], { app: string; db: string; redis: string; vps: string }> = {
  essencial: { app: "768m", db: "512m", redis: "128m", vps: "2 vCPU / 4 GB RAM / 40 GB disco" },
  recomendado: { app: "1536m", db: "768m", redis: "256m", vps: "4 vCPU / 8 GB RAM / 80 GB disco" },
  escala: { app: "3072m", db: "1536m", redis: "512m", vps: "8 vCPU / 16 GB RAM / 160 GB disco" },
};

export interface PackageContext extends SelfHostInput {
  licenseKey: string;
  licenseId: string;
  installationId: string;
  expiresAt: string;
}

export function buildStackFiles(ctx: PackageContext): Record<string, string> {
  const plan = SELF_HOST_PLANS[ctx.plan];
  const lim = PROFILE_LIMITS[ctx.profile];
  const compose = `# WooHub autohospedado — stack do cliente (gerada no painel WooTech)
# Empresa: ${ctx.company} | Domínio: ${ctx.domain} | Plano: ${plan.label}
# Quem hospeda é você, na sua VPS. Conversas e dados ficam neste servidor.
# A WooTech recebe só heartbeat de licença/saúde (metadados), sem conversa.
name: woohub-cliente

services:
  traefik:
    image: traefik:v3.2.1
    restart: unless-stopped
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --entrypoints.web.address=:80
      - --entrypoints.websecure.address=:443
      - --certificatesresolvers.letsencrypt.acme.httpchallenge=true
      - --certificatesresolvers.letsencrypt.acme.httpchallenge.entrypoint=web
      - --certificatesresolvers.letsencrypt.acme.email=\${ACME_EMAIL}
      - --certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json
    ports: ["80:80", "443:443"]
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - traefik-certs:/letsencrypt
    networks: [edge, backend]

  migrate:
    image: \${WOOHUB_IMAGE:?informe a imagem da release liberada no setup}
    restart: "no"
    env_file: [.env]
    command: ["sh", "scripts/migrate.sh"]
    depends_on: [postgres]
    networks: [backend]

  app:
    image: \${WOOHUB_IMAGE:?informe a imagem da release liberada no setup}
    restart: unless-stopped
    env_file: [.env]
    mem_limit: ${lim.app}
    depends_on: [postgres, redis]
    labels:
      - traefik.enable=true
      - traefik.http.routers.woohub.rule=Host(\`${ctx.domain}\`)
      - traefik.http.routers.woohub.entrypoints=websecure
      - traefik.http.routers.woohub.tls.certresolver=letsencrypt
      - traefik.http.services.woohub.loadbalancer.server.port=3000
    networks: [edge, backend]

  postgres:
    image: postgres:16.4-alpine
    restart: unless-stopped
    mem_limit: ${lim.db}
    environment:
      POSTGRES_DB: woohub
      POSTGRES_USER: woohub
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:?gerado pelo instalador}
    volumes: [postgres-data:/var/lib/postgresql/data]
    networks: [backend]

  redis:
    image: redis:7.4-alpine
    restart: unless-stopped
    mem_limit: ${lim.redis}
    volumes: [redis-data:/data]
    networks: [backend]

  minio:
    image: minio/minio:RELEASE.2025-09-07T16-13-09Z
    restart: unless-stopped
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: \${MINIO_ROOT_USER:?gerado pelo instalador}
      MINIO_ROOT_PASSWORD: \${MINIO_ROOT_PASSWORD:?gerado pelo instalador}
    volumes: [minio-data:/data]
    networks: [backend]

volumes: { traefik-certs: {}, postgres-data: {}, redis-data: {}, minio-data: {} }
networks: { edge: {}, backend: { internal: true } }
`;
  const envExample = `# Modelo SEM segredos nossos. O install.sh gera o .env real (0600) na sua VPS.
CLIENT_DOMAIN=${ctx.domain}
ACME_EMAIL=${ctx.email}
INSTALLATION_ID=${ctx.installationId}
LICENSE_KEY=${ctx.licenseKey}
LICENSE_SERVER_URL=https://api.wootech.com.br
LICENSE_MAX_INSTANCES=${ctx.maxInstances} # informativo: o teto vale pela licença validada no servidor WooTech, editar aqui não altera
HEARTBEAT_URL=https://api.wootech.com.br/api/license/heartbeat
WOOHUB_IMAGE=ghcr.io/wootechsc/woohub2:${SELF_HOST_VERSION}
ADMIN_EMAIL=${ctx.email}
# Gerados pelo instalador na sua VPS (nunca compartilhe):
# POSTGRES_PASSWORD=  AUTH_SECRET=  MINIO_ROOT_USER=  MINIO_ROOT_PASSWORD=
# DATABASE_URL=postgresql://woohub:<senha>@postgres:5432/woohub
# Arquivos e áudios: MinIO (nunca Supabase). E-mail: Resend, link no seu domínio.
RESEND_API_KEY=
RESEND_FROM=WooHub <nao-responda@${ctx.domain}>
AI_MODE=byok
`;
  const install = `#!/usr/bin/env bash
# Instalador WooHub autohospedado — roda na VPS do cliente.
set -euo pipefail
cd "$(dirname "$0")"
echo "== Preflight =="
command -v docker >/dev/null || { echo "Docker não encontrado. Instale o Docker Engine e rode de novo."; exit 1; }
docker compose version >/dev/null || { echo "Docker Compose v2 não encontrado."; exit 1; }
RAM_MB=$(free -m | awk '/^Mem:/{print $2}'); DISK_GB=$(df -BG --output=avail . | tail -1 | tr -dc '0-9')
echo "RAM: \${RAM_MB} MB | Disco livre: \${DISK_GB} GB | Recomendado: ${lim.vps}"
[ "\${RAM_MB}" -ge 3500 ] || echo "AVISO: RAM abaixo do mínimo recomendado (4 GB)."
echo "DNS: aponte ${ctx.domain} (A) para o IP público desta VPS antes de subir."
if [ ! -f .env ]; then
  cp .env.example .env
  gen() { head -c 32 /dev/urandom | base64 | tr -d '/+=' | head -c 40; }
  PG=$(gen); AUTH=$(gen); MU="woo$(gen | head -c 12)"; MP=$(gen)
  cat >> .env <<EOF
POSTGRES_PASSWORD=$PG
AUTH_SECRET=$AUTH
MINIO_ROOT_USER=$MU
MINIO_ROOT_PASSWORD=$MP
DATABASE_URL=postgresql://woohub:$PG@postgres:5432/woohub
EOF
  chmod 600 .env
  echo ".env gerado com segredos locais (0600). Não compartilhe."
fi
docker compose pull
docker compose up -d postgres redis minio
docker compose run --rm migrate
docker compose up -d
echo "Subindo. Confira: docker compose ps && curl -I https://${ctx.domain}"
echo "Primeiro acesso: crie o admin com ${ctx.email} na tela inicial."
`;
  const readme = `# WooHub autohospedado — ${ctx.company}

Você hospeda na sua VPS. O painel WooTech só gerou esta stack e guarda a
licença; suas conversas e dados ficam neste servidor.

## Plano
- Licença ${plan.label}: R$ ${(plan.priceCents / 100).toFixed(2).replace(".", ",")} / ${plan.periodLabel}
- Setup: R$ 1.275,00 na assinatura; mensalidade 30 dias depois.
- Limites da licença: **${ctx.maxInstances} instâncias**, ${ctx.maxUsers} usuários.\n- Regra do slot: conta toda instância existente; **excluir libera a vaga**, parar/desativar não libera. Ao atingir o limite, novas instâncias são bloqueadas com caminho de upgrade no painel WooTech. O teto é validado no servidor de licenças — editar arquivo local não altera.
- Licença válida até ${ctx.expiresAt} (renovação pelo painel WooTech).
- VPS recomendada (${ctx.profile}): ${lim.vps}. Custos de VPS/domínio/IA são seus.

## Antes de instalar
1. VPS Linux limpa com Docker Engine + Compose v2.
2. DNS: registro A de \`${ctx.domain}\` para o IP público da VPS.
3. Portas 80 e 443 livres (HTTPS automático via Let's Encrypt).
4. Acesso à imagem da release liberado no setup (registry WooTech).

## Instalar
\`\`\`bash
unzip woohub-autohospedado.zip && cd woohub-autohospedado
chmod +x install.sh scripts/*.sh
./install.sh
\`\`\`

## Operação
- Backup: \`./scripts/backup.sh\` (banco + .env cifrado por você; guarde fora da VPS).
- Atualizar: \`./scripts/update.sh <nova-imagem>\` (backup prévio + health + rollback).
- Voltar versão: \`./scripts/rollback.sh\`.
- Logs: \`docker compose logs -f app\`. Saúde: \`curl https://${ctx.domain}/api/system/health\`.

## O que a WooTech vê
Só heartbeat de metadados (instalação, versão, contagem de instâncias,
estado da licença) para validar a licença e dar suporte. Nenhuma conversa,
contato ou arquivo sai da sua VPS. Inadimplência: 7 dias de grace, depois
somente leitura/exportação — seu dado nunca é apagado por nós.

## Suporte
Fronteira: WooTech responde pelo software e pela licença; VPS, DNS e
backup externo são seus (gestão WooTech opcional, à parte).
`;
  const backup = `#!/usr/bin/env bash
set -euo pipefail; cd "$(dirname "$0")/.."
mkdir -p backups; TS=$(date +%Y%m%d-%H%M%S)
docker compose exec -T postgres pg_dump -U woohub woohub | gzip > "backups/db-$TS.sql.gz"
sha256sum "backups/db-$TS.sql.gz" > "backups/db-$TS.sha256"
echo "Backup em backups/db-$TS.sql.gz — copie para fora da VPS."
`;
  const update = `#!/usr/bin/env bash
# Uso: ./scripts/update.sh ghcr.io/wootechsc/woohub2:<versao-ou-digest>
set -euo pipefail; cd "$(dirname "$0")/.."
NEW="\${1:?informe a nova imagem}"; OLD=$(grep '^WOOHUB_IMAGE=' .env | cut -d= -f2-)
echo "$OLD" > .imagem-anterior
./scripts/backup.sh
sed -i "s|^WOOHUB_IMAGE=.*|WOOHUB_IMAGE=$NEW|" .env
docker compose pull app migrate && docker compose run --rm migrate && docker compose up -d
for i in $(seq 1 30); do curl -fsS "https://${ctx.domain}/api/system/health" >/dev/null && { echo "Atualizado e saudável."; exit 0; }; sleep 5; done
echo "Health falhou — rollback automático."; ./scripts/rollback.sh; exit 1
`;
  const rollback = `#!/usr/bin/env bash
set -euo pipefail; cd "$(dirname "$0")/.."
OLD=$(cat .imagem-anterior)
sed -i "s|^WOOHUB_IMAGE=.*|WOOHUB_IMAGE=$OLD|" .env
docker compose up -d
echo "Rollback para $OLD aplicado. Confira docker compose ps."
`;
  const licenseJson = JSON.stringify({
    produto: "WooHub autohospedado", empresa: ctx.company, dominio: ctx.domain,
    email: ctx.email, plano: ctx.plan, licenca_id: ctx.licenseId,
    installation_id: ctx.installationId, validade: ctx.expiresAt,
    limites: { instancias: ctx.maxInstances, usuarios: ctx.maxUsers, regra_slot: "excluir libera; parar nao libera; teto validado no servidor WooTech" },
    heartbeat: "https://api.wootech.com.br/api/license/heartbeat",
    observacao: "A chave da licença está no .env gerado; não compartilhe este pacote.",
  }, null, 2);
  return {
    "docker-compose.yml": compose,
    ".env.example": envExample,
    "install.sh": install,
    "README.md": readme,
    "licenca.json": licenseJson,
    "scripts/backup.sh": backup,
    "scripts/update.sh": update,
    "scripts/rollback.sh": rollback,
  };
}

// ZIP "store" sem dependência nova (arquivos texto pequenos).
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function zipStore(files: Record<string, string>, root = "woohub-autohospedado"): Buffer {
  const chunks: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8");
    const path = Buffer.from(`${root}/${name}`, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(path.length, 26);
    chunks.push(local, path, data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x800, 8); cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(path.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, path);
    offset += local.length + path.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

// Modelo principal alternativo (Paulo, 2026-12-13): compute/API/WAHA na
// WooTech, Postgres/Supabase e MinIO do cliente. O painel registra só
// endpoints (sem senha); credencial entra pelo cofre seguro e fica cifrada.
// Nenhuma conexão com banco real é feita na geração.
export interface DataClientContext extends PackageContext {
  dbHost: string; dbName: string; minioEndpoint: string; minioBucket: string;
}
export function buildDataClientFiles(ctx: DataClientContext): Record<string, string> {
  const plan = SELF_HOST_PLANS[ctx.plan];
  const readme = `# WooHub — dados do cliente, compute WooTech — ${ctx.company}

Modelo principal: API, painel e instâncias WhatsApp rodam no servidor
WooTech; **banco de dados e arquivos ficam na sua infra**. Não usamos nosso
banco para os seus clientes.

- Plano ${plan.label}: R$ ${(plan.priceCents / 100).toFixed(2).replace(".", ",")} / ${plan.periodLabel}; setup R$ 1.275,00, mensalidade 30 dias depois.
- Licença: até **${ctx.maxInstances} instâncias** e ${ctx.maxUsers} usuários. Excluir instância libera vaga; parar não libera.
- Banco: ${ctx.dbHost} / ${ctx.dbName} (Postgres ou Supabase seu, região sa-east-1 recomendada).
- Arquivos/áudios: MinIO seu em ${ctx.minioEndpoint}, bucket ${ctx.minioBucket}.
- Domínio do painel: ${ctx.domain}. Licença válida até ${ctx.expiresAt}.

## Próximos passos (sem senha em chat/e-mail)
1. Crie um usuário de banco dedicado só para o WooHub (modelo em permissoes-banco.sql).
2. Libere conexão TLS com pooler; restrinja por IP/VPN quando possível.
3. Crie o bucket MinIO privado (modelo em politica-bucket.json) e uma chave só dele.
4. Envie as credenciais pelo link do cofre seguro que a WooTech mandar — nunca por chat.
5. A WooTech valida conexão, roda migrations no seu banco e ativa as instâncias.

## Responsabilidades
- WooTech: compute, API, WhatsApp, atualização, licença e suporte do software.
- Cliente: banco, MinIO, backup/restore dos dados, custo e disponibilidade da infra de dados.
- LGPD: cliente é controlador dos dados dos clientes dele; WooTech é operadora do processamento.
`;
  const sql = `-- Modelo de permissões mínimas (ajuste nomes; rode no SEU Postgres/Supabase)
-- CREATE ROLE woohub_app LOGIN PASSWORD '<definida por você, enviada só pelo cofre>';
-- GRANT CONNECT ON DATABASE ${ctx.dbName} TO woohub_app;
-- GRANT USAGE, CREATE ON SCHEMA public TO woohub_app;
-- Nunca use o usuário admin/postgres do projeto no dia a dia.
`;
  const policy = JSON.stringify({
    Version: "2012-10-17",
    Statement: [{ Effect: "Allow", Action: ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket"],
      Resource: [`arn:aws:s3:::${ctx.minioBucket}`, `arn:aws:s3:::${ctx.minioBucket}/*`] }],
  }, null, 2);
  const licenseJson = JSON.stringify({
    produto: "WooHub dados do cliente (compute WooTech)", empresa: ctx.company,
    dominio: ctx.domain, email: ctx.email, plano: ctx.plan, licenca_id: ctx.licenseId,
    installation_id: ctx.installationId, validade: ctx.expiresAt,
    limites: { instancias: ctx.maxInstances, usuarios: ctx.maxUsers },
    dados: { banco_host: ctx.dbHost, banco: ctx.dbName, minio_endpoint: ctx.minioEndpoint, minio_bucket: ctx.minioBucket },
    status: "aguardando credenciais pelo cofre seguro",
  }, null, 2);
  return { "README.md": readme, "licenca.json": licenseJson,
           "permissoes-banco.sql": sql, "politica-bucket.json": policy };
}
