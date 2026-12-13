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
