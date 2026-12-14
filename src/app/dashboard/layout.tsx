"use client";

// Layout do painel no cliente (separação front/back 2026-12-13): antes lia
// auth()+Prisma no servidor; agora sessão via NextAuth client (cookie na
// origem da API) e config/branding via API. Guardas de papel idênticas às
// do layout servidor; a autorização real continua nas APIs (proxy/back).
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Navbar } from "@/components/dashboard/navbar";
import { RoleBanner } from "@/components/dashboard/role-banner";
import { SessionProvider } from "@/components/dashboard/session-provider";
import { SidebarProvider } from "@/components/dashboard/sidebar-context";
import { SidebarShell } from "@/components/dashboard/sidebar-shell";
import { UpdateChecker } from "@/components/dashboard/update-checker";
import { RegistrationWarning } from "@/components/dashboard/registration-warning";
import { RoleThemeProvider } from "@/components/dashboard/role-theme";
import { Toaster } from "sonner";
import pkg from "../../../package.json";

function DashboardShell({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const pathname = usePathname() || "";
    const searchParams = useSearchParams();
    const router = useRouter();
    const [appName, setAppName] = useState("WOOTECH");
    const [registrationEnabled, setRegistrationEnabled] = useState(true);

    const userRole = (session?.user as any)?.role as string | undefined;

    useEffect(() => {
        if (status === "unauthenticated") {
            const cb = encodeURIComponent(pathname || "/dashboard");
            router.replace(`/auth/login?callbackUrl=${cb}`);
        }
    }, [status, pathname, router]);

    // Guard de papéis: Mega Admin só plataforma; Super só revenda; cliente
    // nunca mega/super. Única exceção: Mega em modo suporte explícito à
    // revenda (?supportResellerId=, auditado nas APIs super-admin).
    useEffect(() => {
        if (status !== "authenticated" || !userRole || !pathname) return;
        const supportMode =
            pathname.startsWith("/dashboard/super-admin") && searchParams.has("supportResellerId");
        if (userRole === "MEGA_ADMIN" && !supportMode) {
            const allowed =
                pathname.startsWith("/dashboard/mega-admin") ||
                pathname === "/dashboard/account" ||
                pathname === "/dashboard/plans" ||
                pathname.startsWith("/dashboard/autohospedar") ||
                pathname.startsWith("/dashboard/system-monitor");
            if (!allowed) router.replace("/dashboard/mega-admin");
        } else if (userRole === "SUPER_ADMIN" || userRole === "SUPERADMIN") {
            if (!pathname.startsWith("/dashboard/super-admin") && pathname !== "/dashboard/account") {
                router.replace("/dashboard/super-admin");
            }
        } else if (userRole !== "MEGA_ADMIN") {
            if (pathname.startsWith("/dashboard/mega-admin") || pathname.startsWith("/dashboard/super-admin")) {
                router.replace("/dashboard");
            }
        }
    }, [status, userRole, pathname, searchParams, router]);

    useEffect(() => {
        if (status !== "authenticated") return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch("/api/settings/branding").then(async (r) => (r.ok ? r : fetch("/api/settings/system")));
                const body = await res.json().catch(() => ({}));
                if (!cancelled && body?.data) {
                    if (body.data.appName) setAppName(body.data.appName);
                    setRegistrationEnabled(body.data.registrationEnabled ?? body.data.enableRegistration ?? true);
                }
            } catch {
                // mantém padrões
            }
            // White-label da revenda (super admin): nome da marca dele.
            if (userRole === "SUPER_ADMIN" || userRole === "SUPERADMIN") {
                try {
                    const res = await fetch("/api/super-admin/branding");
                    const body = await res.json().catch(() => ({}));
                    if (!cancelled && body?.data?.name) setAppName(body.data.name);
                } catch {
                    // mantém nome do sistema
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [status, userRole]);

    if (status === "loading") {
        return (
            <div className="flex h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
                Carregando painel…
            </div>
        );
    }
    if (status === "unauthenticated") return null;

    return (
        <SessionProvider>
            <SidebarProvider>
                <RoleThemeProvider userRole={userRole ?? ""}>
                    <UpdateChecker />
                    <RegistrationWarning role={userRole} registrationEnabled={registrationEnabled} />
                    <div className="flex flex-col h-screen bg-slate-50 relative overflow-hidden" suppressHydrationWarning={true}>
                        <RoleBanner userRole={userRole ?? ""} />
                        <div className="flex flex-1 overflow-hidden min-h-0 relative">
                            <SidebarShell
                                appName={appName}
                                userName={session?.user?.name ?? null}
                                userEmail={session?.user?.email ?? null}
                                version={pkg.version}
                                userRole={userRole ?? ""}
                            />
                            <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative z-10" suppressHydrationWarning={true}>
                                <Navbar appName={appName} userRole={userRole ?? ""} />
                                <main className="flex-1 overflow-auto overflow-x-hidden min-w-0 p-3 sm:p-6 lg:p-8 styled-scrollbar bg-slate-50/60">
                                    {children}
                                </main>
                            </div>
                        </div>
                        <Toaster />
                    </div>
                </RoleThemeProvider>
            </SidebarProvider>
        </SessionProvider>
    );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={null}>
            <DashboardShell>{children}</DashboardShell>
        </Suspense>
    );
}
