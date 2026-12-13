"use client";

// Antes: auth()+cookie+canAccessSession no servidor. Agora: sessão client,
// cookie sessionId lido no navegador e acesso validado pela API
// (/api/sessions lista só as acessíveis; chat APIs retornam 403 sem acesso).
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { ChatInterface } from "@/components/chat/chat-interface";
import { ChatLayoutClient } from "@/components/chat/chat-layout-client";
import { SessionGuard } from "@/components/dashboard/session-guard";
import { getCookie } from "@/lib/client-cookie";

function useValidSessionId() {
    const { data: session, status } = useSession();
    const [validSessionId, setValidSessionId] = useState<string | null>(null);
    const [checked, setChecked] = useState(false);
    useEffect(() => {
        if (status !== "authenticated") return;
        const cookieId = getCookie("sessionId");
        if (!cookieId) { setChecked(true); return; }
        let cancelled = false;
        fetch("/api/sessions")
            .then((r) => r.json())
            .then((body) => {
                const list = body?.data ?? [];
                if (!cancelled && list.some((s: any) => s.sessionId === cookieId)) {
                    setValidSessionId(cookieId);
                }
            })
            .catch(() => {})
            .finally(() => { if (!cancelled) setChecked(true); });
        return () => { cancelled = true; };
    }, [status]);
    return { session, status, validSessionId, checked };
}

export default function ChatWithJidPage() {
    const { session, validSessionId, checked } = useValidSessionId();
    // Export estático: o JID real vem do pathname (Pages reescreve p/ esta página).
    const rawJid = typeof window !== "undefined"
        ? decodeURIComponent(window.location.pathname.split("/").filter(Boolean).pop() || "")
        : "";
    let clean = rawJid.replace(/\D/g, "");
    if (clean.startsWith("0")) clean = "62" + clean.substring(1);
    const resolvedJid = `${clean}@s.whatsapp.net`;
    if (checked && !session?.user?.id) return <div>Unauthorized</div>;
    if (!checked) return null;
    if (!validSessionId) {
        return (
            <SessionGuard>
                <ChatInterface sessionId={null} />
            </SessionGuard>
        );
    }
    return (
        <div className="h-[calc(100vh-6.5rem)] sm:h-[calc(100vh-6rem)]">
            <ChatLayoutClient
                key={`${validSessionId}-${resolvedJid}`}
                sessionId={validSessionId}
                initialJid={resolvedJid}
            />
        </div>
    );
}
