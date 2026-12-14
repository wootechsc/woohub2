"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, QrCode, RefreshCw, LifeBuoy } from "lucide-react";

type State = {
    name: string;
    connected: boolean;
    status: string;
    qr: string | null;
    phone: string | null;
};

function ConnectInner() {
    const token = useSearchParams().get("token") || "";
    const [state, setState] = useState<State | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [generating, setGenerating] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await fetch(`/api/public/connect?token=${encodeURIComponent(token)}`);
            const data = await res.json();
            if (!res.ok || !data.data) {
                setError(data.message || "Link inválido ou expirado.");
                return;
            }
            setError(null);
            setState(data.data);
        } catch {
            setError("Não foi possível carregar. Confira sua internet e recarregue a página.");
        }
    }, [token]);

    useEffect(() => {
        load();
        const timer = setInterval(load, 3000);
        return () => clearInterval(timer);
    }, [load]);

    const newQr = async () => {
        setGenerating(true);
        try {
            const res = await fetch("/api/public/connect", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, action: "qr" }),
            });
            const data = await res.json();
            if (!res.ok) setError(data.message || "Aguarde alguns segundos e tente de novo.");
            else setState((prev) => (prev ? { ...prev, qr: null, status: "CONNECTING" } : prev));
        } finally {
            setGenerating(false);
            setTimeout(load, 1500);
        }
    };

    return (
        <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 p-8 text-center space-y-5">
                <div className="text-2xl font-extrabold text-slate-900">
                    Woo<span className="text-[#FF6600]">Hub</span>
                </div>
                {error && !state ? (
                    <>
                        <p className="text-sm text-red-600 font-medium">{error}</p>
                        <a href="/suporte" className="inline-flex items-center gap-2 text-sm font-bold text-[#FF6600]">
                            <LifeBuoy className="h-4 w-4" /> Falar com o suporte 24 horas
                        </a>
                    </>
                ) : !state ? (
                    <p className="flex items-center justify-center gap-2 text-sm text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Carregando sua instância…
                    </p>
                ) : state.connected ? (
                    <>
                        <CheckCircle2 className="h-16 w-16 text-emerald-500 mx-auto" />
                        <h1 className="text-xl font-extrabold text-slate-900">WhatsApp conectado!</h1>
                        <p className="text-sm text-slate-500">
                            A instância <strong>{state.name}</strong>
                            {state.phone ? <> ({state.phone})</> : null} já está ativa. Pode fechar esta página.
                        </p>
                    </>
                ) : (
                    <>
                        <h1 className="text-xl font-extrabold text-slate-900">Conectar {state.name}</h1>
                        <p className="text-sm text-slate-500">
                            No celular do número que vai conectar: WhatsApp &gt; Configurações &gt; Aparelhos
                            conectados &gt; Conectar aparelho — e escaneie o QR Code abaixo.
                        </p>
                        <div className="mx-auto h-64 w-64 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
                            {state.qr ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={state.qr} alt="QR Code para conectar o WhatsApp" className="h-full w-full" />
                            ) : (
                                <p className="flex flex-col items-center gap-2 text-sm text-slate-500 px-4">
                                    <QrCode className="h-8 w-8" />
                                    <Loader2 className="h-4 w-4 animate-spin" /> Gerando QR Code…
                                </p>
                            )}
                        </div>
                        <button
                            onClick={newQr}
                            disabled={generating}
                            className="inline-flex items-center gap-2 bg-[#FF6600] hover:bg-[#FF5500] disabled:opacity-60 text-white font-bold rounded-xl text-sm px-5 py-2.5"
                        >
                            <RefreshCw className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
                            Gerar novo QR Code
                        </button>
                        {error ? <p className="text-xs text-red-600">{error}</p> : null}
                        <p className="text-xs text-slate-400">
                            O QR Code muda a cada poucos segundos — escaneie o que está na tela. Precisa de ajuda?{" "}
                            <a href="/suporte" className="font-bold text-[#FF6600]">Suporte 24 horas</a>
                        </p>
                    </>
                )}
            </div>
        </main>
    );
}

export default function ConnectPage() {
    return (
        <Suspense fallback={null}>
            <ConnectInner />
        </Suspense>
    );
}
