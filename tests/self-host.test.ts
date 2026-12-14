import { describe, expect, it } from "vitest";
import { buildStackFiles, normalizeDomain, zipStore, SELF_HOST_PLANS } from "@/lib/self-host";

describe("autohospedar / gerar stack", () => {
  it("preços aprovados por Paulo", () => {
    expect(SELF_HOST_PLANS.mensal.priceCents).toBe(16745);
    expect(SELF_HOST_PLANS.semestral.priceCents).toBe(85170);
    expect(SELF_HOST_PLANS.anual.priceCents).toBe(149940);
  });
  it("domínio do cliente, nunca o nosso", () => {
    expect(normalizeDomain("https://Hub.Empresa.com.br/")).toBe("hub.empresa.com.br");
    expect(normalizeDomain("hub.wootech.com.br")).toBeNull();
    expect(normalizeDomain("sem-dominio")).toBeNull();
  });
  it("pacote completo sem segredo nosso", () => {
    const files = buildStackFiles({
      plan: "anual", domain: "hub.empresa.com.br", email: "ti@empresa.com.br",
      company: "Empresa Teste", maxInstances: 5, maxUsers: 10, profile: "recomendado",
      licenseKey: "WOHUB-TESTE", licenseId: "lic1", installationId: "inst1",
      expiresAt: "2027-12-13",
    });
    expect(Object.keys(files)).toEqual(expect.arrayContaining([
      "docker-compose.yml", ".env.example", "install.sh", "README.md",
      "licenca.json", "scripts/backup.sh", "scripts/update.sh", "scripts/rollback.sh",
    ]));
    expect(files["docker-compose.yml"]).toContain("hub.empresa.com.br");
    expect(files["docker-compose.yml"]).toContain("443:443");
    expect(files["README.md"]).toContain("na sua VPS");
    const all = Object.values(files).join("\n");
    expect(all).not.toMatch(/sk-|BEGIN .*PRIVATE KEY|service_role/i);
    const zip = zipStore(files);
    expect(zip.subarray(0, 2).toString()).toBe("PK");
    expect(zip.includes(Buffer.from("woohub-autohospedado/install.sh"))).toBe(true);
  });
});

import { decideInstanceCreation, resolveLicenseMaxInstances, __resetLicenseLimitCache } from "@/lib/instance-limit";

describe("limite de instâncias por licença", () => {
  it("positivo abaixo do teto, negativo no teto com upgrade", () => {
    expect(decideInstanceCreation(4, 5).allowed).toBe(true);
    const blocked = decideInstanceCreation(5, 5);
    expect(blocked.allowed).toBe(false);
    expect(blocked.message).toContain("Exclua uma instância");
    expect(blocked.message).toContain("upgrade");
    // excluir libera: uso cai e volta a permitir
    expect(decideInstanceCreation(4, 5).allowed).toBe(true);
  });
  it("teto vem do servidor de licenças, não de edição local", async () => {
    __resetLicenseLimitCache();
    const fakeFetch = async () => new Response(JSON.stringify({
      valid: true, data: { limits: { maxInstances: 3 } },
    }), { status: 200 });
    const max = await resolveLicenseMaxInstances(fakeFetch as any,
      { LICENSE_KEY: "WOHUB-X", LICENSE_MAX_INSTANCES: "999", DEPLOYMENT_MODE: "WHITE_LABEL" } as any);
    expect(max).toBe(3);
  });
  it("licença inválida bloqueia criação; sem LICENSE_KEY é SaaS", async () => {
    __resetLicenseLimitCache();
    const fakeFetch = async () => new Response(JSON.stringify({ valid: false }), { status: 403 });
    await expect(resolveLicenseMaxInstances(fakeFetch as any, { LICENSE_KEY: "WOHUB-X", DEPLOYMENT_MODE: "WHITE_LABEL" } as any))
      .rejects.toThrow(/Licença autohospedada inválida/);
    expect(await resolveLicenseMaxInstances(fakeFetch as any, {} as any)).toBeNull();
    expect(await resolveLicenseMaxInstances(fakeFetch as any, { LICENSE_KEY: "WOHUB-X", DEPLOYMENT_MODE: "CENTRAL" } as any)).toBeNull();
  });
});

import { buildDataClientFiles } from "@/lib/self-host";
describe("dados do cliente, compute WooTech", () => {
  it("pacote de conexão sem senha e sem compose de app", () => {
    const files = buildDataClientFiles({
      plan: "anual", domain: "hub.empresa.com.br", email: "ti@empresa.com.br",
      company: "Empresa Teste", maxInstances: 5, maxUsers: 10, profile: "recomendado",
      licenseKey: "WOHUB-TESTE", licenseId: "lic1", installationId: "inst1",
      expiresAt: "2027-12-13", dbHost: "db.empresa.com.br", dbName: "woohub",
      minioEndpoint: "https://arquivos.empresa.com.br", minioBucket: "woohub-arquivos",
    });
    expect(files["README.md"]).toContain("Não usamos nosso");
    expect(files["docker-compose.yml"]).toBeUndefined();
    expect(Object.values(files).join("\n")).not.toMatch(/WOHUB-TESTE|password\s*=\s*\S+/i);
  });
});
