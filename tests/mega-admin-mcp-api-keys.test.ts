import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("Mega Admin: MCP + criar APIs, tudo liberado", () => {
    it("layout não restringe rota do Mega Admin, mas mantém cliente fora do mega/super", () => {
        const layout = read("src/app/dashboard/layout.tsx");
        expect(layout).toContain("TODAS as funções liberadas");
        expect(layout).toContain('pathname.startsWith("/dashboard/mega-admin")');
        expect(layout).not.toContain('router.replace("/dashboard/mega-admin")');
    });

    it("menus desktop e mobile têm MCP, Chaves de API e operação", () => {
        const sidebar = read("src/components/dashboard/sidebar-nav.tsx");
        const mobile = read("src/components/dashboard/mobile-nav.tsx");
        for (const source of [sidebar, mobile]) {
            expect(source).toContain('href: "/dashboard/mega-admin/mcp"');
            expect(source).toContain('href: "/dashboard/api-keys"');
            expect(source).toContain('label: "Chaves de API"');
        }
        expect(sidebar).toContain("[...megaAdminGroups, ...operationalGroups]");
        expect(mobile).toContain("[...megaAdminMobileGroups, ...navGroups]");
    });

    it("Mega Admin sem empresa ganha empresa própria (chaves de API funcionam)", () => {
        const access = read("src/lib/access.ts");
        expect(access).toContain("} else if (!isSuperAdmin) {");
        expect(access).toContain("ensureTenantForUser(user)");
        const route = read("src/app/api/api-keys/route.ts");
        expect(route).toContain('can(user, "apikeys:write")');
    });

    it("página MCP mostra endpoint, Bearer e caminho para criar a chave", () => {
        const page = read("src/app/dashboard/mega-admin/mcp/page.tsx");
        expect(page).toContain("https://mcp.wootech.com.br/mcp");
        expect(page).toContain("Authorization");
        expect(page).toContain('href="/dashboard/api-keys"');
        expect(page).toContain("enviar_mensagem");
    });
});
