"use client";

import { SupportChat } from "@/components/support/support-chat";

export default function AccountSupportPage() {
    return (
        <div className="space-y-4 max-w-3xl mx-auto">
            <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">Suporte 24 horas</h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Agente responde na hora, já enxergando suas instâncias. Não resolveu? Escala para a equipe em
                    tempo real.
                </p>
            </div>
            <SupportChat mode="account" />
        </div>
    );
}
