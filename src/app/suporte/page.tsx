"use client";

import { SupportChat } from "@/components/support/support-chat";

export default function PublicSupportPage() {
    return (
        <main className="min-h-screen bg-slate-50 p-4 sm:p-8">
            <div className="max-w-2xl mx-auto space-y-4">
                <div className="text-center">
                    <p className="text-2xl font-extrabold text-slate-900">
                        Woo<span className="text-[#FF6600]">Hub</span>
                    </p>
                    <h1 className="text-lg font-bold text-slate-800 mt-1">Suporte 24 horas</h1>
                    <p className="text-sm text-slate-500">
                        Agente responde na hora. Não resolveu? A equipe assume em tempo real.
                    </p>
                </div>
                <SupportChat mode="public" />
            </div>
        </main>
    );
}
