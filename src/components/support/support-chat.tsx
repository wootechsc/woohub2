"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LifeBuoy, Loader2, Send } from "lucide-react";

type Message = { id: string; author: string; body: string; createdAt: string };
type Ticket = {
    id: string;
    status: string;
    accessToken?: string;
    messages: Message[];
};

/**
 * Chat de suporte 24h. mode="account": aba dentro da conta do cliente.
 * mode="public": página pública /suporte (pede contato na primeira mensagem).
 * O agente responde na hora; sem resolução, escala e a equipe assume aqui.
 */
export function SupportChat({ mode }: { mode: "account" | "public" }) {
    const [ticket, setTicket] = useState<Ticket | null>(null);
    const [input, setInput] = useState("");
    const [name, setName] = useState("");
    const [contact, setContact] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const bottomRef = useRef<HTMLDivElement>(null);

    const refresh = useCallback(async () => {
        if (!ticket) return;
        try {
            const url =
                mode === "account"
                    ? `/api/support/tickets/${ticket.id}/messages`
                    : `/api/support/public/tickets/${ticket.id}/messages?token=${encodeURIComponent(ticket.accessToken || "")}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.data) setTicket(data.data);
        } catch {
            /* polling silencioso */
        }
    }, [ticket, mode]);

    useEffect(() => {
        if (!ticket) return;
        const timer = setInterval(refresh, 5000);
        return () => clearInterval(timer);
    }, [ticket, refresh]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [ticket?.messages.length]);

    const send = async () => {
        const message = input.trim();
        if (!message || loading) return;
        setLoading(true);
        setError(null);
        try {
            let res: Response;
            if (!ticket) {
                if (mode === "public" && !contact.trim()) {
                    setError("Informe seu e-mail ou WhatsApp para a equipe te responder.");
                    setLoading(false);
                    return;
                }
                const isEmail = contact.includes("@");
                res = await fetch(mode === "account" ? "/api/support/tickets" : "/api/support/public/tickets", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        message,
                        clientName: name.trim() || undefined,
                        clientEmail: isEmail ? contact.trim() : undefined,
                        clientPhone: !isEmail && contact.trim() ? contact.trim() : undefined,
                    }),
                });
            } else {
                const url =
                    mode === "account"
                        ? `/api/support/tickets/${ticket.id}/messages`
                        : `/api/support/public/tickets/${ticket.id}/messages`;
                res = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ message, token: ticket.accessToken }),
                });
            }
            const data = await res.json();
            if (!res.ok || !data.data) throw new Error(data.message || "Falha ao enviar");
            setTicket(data.data);
            setInput("");
        } catch (e) {
            setError(e instanceof Error ? e.message : "Falha ao enviar. Tente de novo.");
        } finally {
            setLoading(false);
        }
    };

    const statusLabel =
        ticket?.status === "ESCALATED"
            ? "Escalado para a equipe — especialista assumindo"
            : ticket?.status === "ANSWERED"
              ? "Equipe respondeu"
              : ticket?.status === "RESOLVED"
                ? "Resolvido"
                : "Agente de suporte online";

    return (
        <div className="flex flex-col h-[70vh] max-h-[720px] bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 bg-slate-50">
                <span className="h-10 w-10 rounded-full bg-[#FF6600] text-white flex items-center justify-center">
                    <LifeBuoy className="h-5 w-5" />
                </span>
                <div>
                    <p className="font-extrabold text-slate-900 text-sm">Suporte WooTech — 24 horas</p>
                    <p className="text-xs text-emerald-600 font-semibold">● {statusLabel}</p>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {!ticket && (
                    <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm text-slate-800 whitespace-pre-wrap">
                        Olá! Sou o agente de suporte WooTech, 24 horas. Resolvo na hora conexão/QR Code, instância
                        desconectada, API, MCP e planos — e se eu não resolver, escalo para a equipe em tempo real.
                        O que está acontecendo?
                    </div>
                )}
                {ticket?.messages.map((m) => (
                    <div
                        key={m.id}
                        className={
                            m.author === "CLIENT"
                                ? "ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#FF6600] text-white px-4 py-3 text-sm whitespace-pre-wrap"
                                : "max-w-[85%] rounded-2xl rounded-bl-sm bg-slate-100 px-4 py-3 text-sm text-slate-800 whitespace-pre-wrap"
                        }
                    >
                        {m.author !== "CLIENT" && (
                            <p className="text-[10px] font-bold uppercase tracking-wide opacity-60 mb-1">
                                {m.author === "TEAM" ? "Equipe WooTech" : "Agente de suporte"}
                            </p>
                        )}
                        {m.body}
                    </div>
                ))}
                <div ref={bottomRef} />
            </div>

            {mode === "public" && !ticket && (
                <div className="px-5 pb-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Seu nome"
                        className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:ring-2 focus:ring-[#FF6600]"
                    />
                    <input
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder="E-mail ou WhatsApp"
                        className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:ring-2 focus:ring-[#FF6600]"
                    />
                </div>
            )}
            {error && <p className="px-5 pb-1 text-xs text-red-600 font-medium">{error}</p>}
            <div className="flex items-end gap-2 p-4 border-t border-slate-100">
                <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            send();
                        }
                    }}
                    rows={2}
                    placeholder="Descreva o problema… (ex.: minha instância desconectou)"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#FF6600] resize-none"
                />
                <button
                    onClick={send}
                    disabled={loading || !input.trim()}
                    className="h-11 w-11 rounded-xl bg-[#FF6600] hover:bg-[#FF5500] disabled:opacity-50 text-white flex items-center justify-center"
                    aria-label="Enviar"
                >
                    {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                </button>
            </div>
        </div>
    );
}
