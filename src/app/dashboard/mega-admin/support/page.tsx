"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, LifeBuoy, Loader2, Send } from "lucide-react";

type Message = { id: string; author: string; body: string; createdAt: string };
type Ticket = {
    id: string; status: string; priority: string;
    clientName: string | null; clientEmail: string | null; clientPhone: string | null;
    subject: string; updatedAt: string; messages: Message[];
};

const STATUS: Record<string, string> = {
    ESCALATED: "🆘 Escalado", ANSWERED: "Respondido", AGENT: "Com o agente", RESOLVED: "Resolvido",
};

export default function MegaAdminSupportPage() {
    const [tickets, setTickets] = useState<Ticket[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [reply, setReply] = useState("");
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await fetch("/api/support/queue");
            const data = await res.json();
            if (Array.isArray(data.data)) {
                setTickets(data.data);
                setSelectedId((prev) => prev ?? data.data[0]?.id ?? null);
            }
        } finally { setLoading(false); }
    }, []);

    useEffect(() => {
        load();
        const timer = setInterval(load, 5000);
        return () => clearInterval(timer);
    }, [load]);

    const selected = tickets.find((t) => t.id === selectedId) || null;
    const escalated = tickets.filter((t) => t.status === "ESCALATED").length;

    const send = async (resolve: boolean) => {
        if (!selected || !reply.trim()) return;
        setSending(true);
        try {
            await fetch(`/api/support/tickets/${selected.id}/team`, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: reply.trim(), resolve }),
            });
            setReply("");
            await load();
        } finally { setSending(false); }
    };

    return (
        <main className="space-y-4 p-6">
            <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <LifeBuoy className="h-6 w-6 text-[#FF6600]" /> Suporte 24 horas — fila da equipe
                </h1>
                <p className="text-sm text-slate-500">
                    {escalated > 0 ? `${escalated} chamado(s) escalado(s) aguardando a equipe.` : "Nenhum chamado escalado agora. O agente está atendendo."}
                </p>
            </div>
            {loading ? (
                <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando fila…</p>
            ) : tickets.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhum chamado aberto.</p>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
                    <div className="space-y-2">
                        {tickets.map((t) => (
                            <button key={t.id} onClick={() => setSelectedId(t.id)}
                                className={`w-full text-left rounded-2xl border p-3 text-sm ${t.id === selectedId ? "border-[#FF6600] bg-orange-50" : "border-slate-200 bg-white"}`}>
                                <p className="font-bold text-slate-900 truncate">{t.clientName || t.clientEmail || t.clientPhone || "Cliente"}</p>
                                <p className="text-xs text-slate-500 truncate">{t.subject}</p>
                                <p className="text-xs font-semibold mt-1">{STATUS[t.status] || t.status}</p>
                            </button>
                        ))}
                    </div>
                    {selected && (
                        <div className="bg-white rounded-3xl border border-slate-200 flex flex-col h-[70vh]">
                            <div className="px-5 py-3 border-b border-slate-100 text-sm">
                                <p className="font-extrabold text-slate-900">{selected.clientName || "Cliente"}{" "}
                                    <span className="font-medium text-slate-500">{selected.clientEmail || selected.clientPhone || ""}</span></p>
                                <p className="text-xs font-semibold">{STATUS[selected.status] || selected.status}</p>
                            </div>
                            <div className="flex-1 overflow-y-auto p-5 space-y-3">
                                {selected.messages.map((m) => (
                                    <div key={m.id} className={m.author === "CLIENT"
                                        ? "max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm whitespace-pre-wrap"
                                        : "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#FF6600] text-white px-4 py-3 text-sm whitespace-pre-wrap"}>
                                        <p className="text-[10px] font-bold uppercase tracking-wide opacity-60 mb-1">
                                            {m.author === "CLIENT" ? "Cliente" : m.author === "TEAM" ? "Equipe" : "Agente"}
                                        </p>
                                        {m.body}
                                    </div>
                                ))}
                            </div>
                            <div className="p-4 border-t border-slate-100 space-y-2">
                                <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2}
                                    placeholder="Responder como equipe WooTech…"
                                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#FF6600] resize-none" />
                                <div className="flex gap-2">
                                    <button onClick={() => send(false)} disabled={sending || !reply.trim()}
                                        className="inline-flex items-center gap-2 bg-[#FF6600] hover:bg-[#FF5500] disabled:opacity-50 text-white font-bold rounded-xl text-sm px-4 py-2">
                                        <Send className="h-4 w-4" /> Responder
                                    </button>
                                    <button onClick={() => send(true)} disabled={sending || !reply.trim()}
                                        className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-sm px-4 py-2">
                                        <CheckCircle2 className="h-4 w-4" /> Responder e resolver
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </main>
    );
}
