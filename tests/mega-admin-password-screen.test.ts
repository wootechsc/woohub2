import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("troca de senha do Mega Admin na tela", () => {
    it("guard permite a própria conta sem liberar o painel de cliente", () => {
        const layout = read("src/app/dashboard/layout.tsx");
        expect(layout).toContain('pathname === "/dashboard/account"');
        expect(layout).toContain('router.replace("/dashboard/mega-admin")');
    });

    it("menus desktop e mobile apontam para Minha conta e senha", () => {
        for (const path of [
            "src/components/dashboard/sidebar-nav.tsx",
            "src/components/dashboard/mobile-nav.tsx",
        ]) {
            const source = read(path);
            expect(source).toContain('href: "/dashboard/account"');
            expect(source).toContain('label: "Minha conta e senha"');
        }
    });

    it("tela confirma a nova senha e endpoint limita tentativas", () => {
        const page = read("src/app/dashboard/account/page.tsx");
        const route = read("src/app/api/user/profile/route.ts");
        expect(page).toContain("Confirmar nova senha");
        expect(page).toContain('autoComplete="new-password"');
        expect(route).toContain("password-change:${user.id}");
        expect(route).toContain("bcrypt.compare(parsed.data.currentPassword, record.password)");
        expect(route).toContain("user.password.change");
    });
});
