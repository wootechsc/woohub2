"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2, QrCode, Sparkles, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-base";
import { filterOnboardingPlans } from "@/lib/onboarding";

type Plan = { id: string; code: string; name: string; description?: string | null; priceCents: number; period?: string; maxInstances: number; maxUsers: number; trialDays?: number; commercialMode?: string | null; resellerId?: string | null; sort?: number | null; status?: string };
type Trial = { endsAt: string; state: "active" | "expired" | "plan_selected"; remainingMs: number };
type Check = { label: string; configured: boolean; reachable: boolean; status: number | null; message: string };

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function OnboardingPage() {
    const router = useRouter();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [customerType, setCustomerType] = useState<"DIRECT" | "RESELLER">("DIRECT");
    const [planCode, setPlanCode] = useState("");
    const [domain, setDomain] = useState("");
    const [supabaseUrl, setSupabaseUrl] = useState("");
    const [minioUrl, setMinioUrl] = useState("");
    const [checks, setChecks] = useState<Check[]>([]);
    const [loading, setLoading] = useState(false);
    const [loadingPlans, setLoadingPlans] = useState(true);
    const [plansError, setPlansError] = useState("");
    const [plansReload, setPlansReload] = useState(0);
    const [trial, setTrial] = useState<Trial | null>(null);
    const [nowMs, setNowMs] = useState(() => Date.now());

    // Conta teste de 3h: prazo/contagem vêm da API (GET /api/onboarding).
    useEffect(() => {
        fetch(apiUrl("/api/onboarding"), { credentials: "include" })
            .then(async (response) => (response.ok ? response.json().catch(() => ({})) : {}))
            .then((body) => setTrial(body.data?.trial ?? null))
            .catch(() => setTrial(null));
    }, []);
    useEffect(() => {
        if (!trial || trial.state !== "active") return;
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [trial]);
    const trialRemainingMs = trial ? Math.max(0, new Date(trial.endsAt).getTime() - nowMs) : 0;
    const trialExpired = Boolean(trial && trial.state !== "plan_selected" && (trial.state === "expired" || trialRemainingMs <= 0));
    const countdown = (() => {
        const totalSec = Math.floor(trialRemainingMs / 1000);
        const h = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), sec = totalSec % 60;
        return `${h}h ${String(m).padStart(2, "0")}min ${String(sec).padStart(2, "0")}s`;
    })();

    useEffect(() => {
        let cancelled = false;
        setLoadingPlans(true);
        setPlansError("");
        fetch(apiUrl(`/api/plans?customerType=${customerType}`), { credentials: "include" })
            .then(async (response) => {
                const body = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error("Não foi possível carregar os planos. Tente novamente.");
                return body;
            })
            .then((body) => { if (!cancelled) setPlans(body.data ?? []); })
            .catch(() => {
                if (cancelled) return;
                setPlans([]);
                setPlansError("Não foi possível carregar os planos. Tente novamente.");
            })
            .finally(() => { if (!cancelled) setLoadingPlans(false); });
        return () => { cancelled = true; };
    }, [customerType, plansReload]);

    const visiblePlans = filterOnboardingPlans(plans, customerType);
    useEffect(() => {
        if (!visiblePlans.some((p) => p.code === planCode)) setPlanCode(visiblePlans[0]?.code ?? "");
    }, [customerType, plans]); // eslint-disable-line react-hooks/exhaustive-deps

    function selectCustomerType(value: "DIRECT" | "RESELLER") {
        setCustomerType(value);
        setChecks([]);
        if (value === "DIRECT") {
            setSupabaseUrl("");
            setMinioUrl("");
            setDomain("");
        }
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        setLoading(true);
        setChecks([]);
        try {
            const response = await fetch(apiUrl("/api/onboarding"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerType, planCode, domain: customerType === "RESELLER" ? domain : "", supabaseUrl: customerType === "RESELLER" ? supabaseUrl : "", minioUrl: customerType === "RESELLER" ? minioUrl : "" }) });
            const body = await response.json().catch(() => ({}));
            if (body.data?.checks) setChecks(body.data.checks);
            if (!response.ok) throw new Error(response.status === 401 ? "Sua sessão expirou. Entre novamente para continuar." : (body.message || "Não foi possível concluir agora. Tente novamente."));
            toast.success("Tudo pronto! Agora conecte seu primeiro número.");
            setTimeout(() => router.push("/dashboard/sessions?new=1"), 500);
        } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível concluir agora. Tente novamente."); }
        finally { setLoading(false); }
    }

    const selected = visiblePlans.find((p) => p.code === planCode);

    return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:py-10"><div className="mx-auto max-w-4xl">
        <div className="mb-8 text-center sm:text-left">
            <p className="text-sm font-bold uppercase tracking-widest text-orange-600">WooHub</p>
            <h1 className="mt-2 text-3xl font-bold">Conecte seu WhatsApp em minutos</h1>
            <p className="mt-2 text-slate-600">{trialExpired ? "Seu teste gratuito de 3 horas terminou. Selecione um plano abaixo para continuar usando a API e suas instâncias." : "Você tem 3 horas de teste gratuito a partir do cadastro. Escolha quantos números quer usar, escaneie o QR Code e teste sem cartão."}</p>
            {trial && trial.state !== "plan_selected" && (
                <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ring-1 ${trialExpired ? "bg-red-50 text-red-800 ring-red-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200"}`} role="status">
                    {trialExpired
                        ? "Teste de 3 horas encerrado — selecione um plano para liberar sua conta."
                        : `Teste gratuito ativo: restam ${countdown} (até ${new Date(trial.endsAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}). Selecione um plano para continuar depois do teste.`}
                </div>
            )}
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-medium text-slate-600 sm:justify-start">
                {["3 horas grátis", "QR Code em minutos", "API e webhook prontos"].map((item) => <span key={item} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 ring-1 ring-slate-200"><Check size={14} className="text-emerald-600" />{item}</span>)}
            </div>
        </div>
        <form onSubmit={submit} className="space-y-6">
            <Card><CardHeader><CardTitle>1. Como você quer usar?</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
                {[
                    { value: "DIRECT", icon: Sparkles, title: "Para minha empresa", text: "Conecte seus números e comece a vender e atender pelo WhatsApp." },
                    { value: "RESELLER", icon: Store, title: "Revender com minha marca", text: "Ofereça instâncias aos seus clientes com sua marca e suas regras." },
                ].map((item) => <button type="button" key={item.value} onClick={() => selectCustomerType(item.value as "DIRECT" | "RESELLER")} className={`rounded-xl border p-5 text-left transition ${customerType === item.value ? "border-orange-500 bg-orange-50 ring-2 ring-orange-200" : "border-slate-200 bg-white hover:border-orange-300"}`}><div className="flex items-center gap-3"><item.icon className="text-orange-600" size={20} /><strong>{item.title}</strong></div><p className="mt-2 text-sm text-slate-600">{item.text}</p></button>)}
            </CardContent></Card>

            <Card><CardHeader><CardTitle>2. Quantos números você precisa?</CardTitle></CardHeader><CardContent>
                {loadingPlans ? <p className="text-sm text-slate-500">Carregando planos...</p> : <div className="grid gap-3 md:grid-cols-3">{visiblePlans.map((plan) => <button type="button" key={plan.id} onClick={() => setPlanCode(plan.code)} className={`rounded-xl border p-4 text-left ${planCode === plan.code ? "border-orange-500 bg-orange-50 ring-2 ring-orange-100" : "border-slate-200"}`}><strong>{plan.name}</strong><p className="mt-1 text-xs text-slate-500">Até {plan.maxInstances} número(s) · {plan.maxUsers} usuário(s)</p><p className="mt-3 text-xl font-bold text-orange-600">{money(plan.priceCents)}<span className="text-xs font-medium text-slate-500">{plan.period === "YEARLY" ? "/ano" : "/mês"}</span></p><p className="mt-1 text-xs font-medium text-emerald-700">{customerType === "DIRECT" ? "3 horas grátis para testar" : `${plan.trialDays || 7} dias grátis para testar`}</p></button>)}</div>}
                {!loadingPlans && plansError && <div className="flex flex-wrap items-center gap-3 text-sm text-red-700"><p>{plansError}</p><Button type="button" variant="outline" size="sm" onClick={() => setPlansReload((value) => value + 1)}>Tentar novamente</Button></div>}
                {!loadingPlans && !plansError && visiblePlans.length === 0 && <p className="text-sm text-slate-600">Estamos preparando os planos para este perfil. Fale com nosso time para começar.</p>}
            </CardContent></Card>

            {customerType === "RESELLER" && <Card><CardHeader><CardTitle>3. Sua operação com sua marca</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium">Endereço da sua operação<input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="app.suaempresa.com.br" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                <label className="text-sm font-medium">Conexão de dados dos seus clientes<input value={supabaseUrl} onChange={(e) => setSupabaseUrl(e.target.value)} placeholder="https://dados.suaempresa.com.br" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                <label className="text-sm font-medium">Conexão de arquivos dos seus clientes<input value={minioUrl} onChange={(e) => setMinioUrl(e.target.value)} placeholder="https://arquivos.suaempresa.com.br" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                <p className="self-end text-xs text-slate-500">Validamos as conexões antes de liberar sua operação.</p>
            </CardContent></Card>}

            {checks.length > 0 && <Card><CardHeader><CardTitle>Validação das conexões</CardTitle></CardHeader><CardContent className="space-y-2">{checks.map((check) => <div key={check.label} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"><span>{check.label}</span><span className={check.reachable || !check.configured ? "text-emerald-700" : "text-red-700"}>{check.message}</span></div>)}</CardContent></Card>}

            <div className="rounded-2xl bg-slate-900 p-5 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
                <div>
                    <p className="flex items-center gap-2 font-bold"><QrCode size={18} className="text-orange-400" /> Próximo passo: conectar seu número</p>
                    <p className="mt-1 text-sm text-slate-300">{selected ? `${selected.name}: até ${selected.maxInstances} número(s) por ${money(selected.priceCents)}${selected.period === "YEARLY" ? "/ano" : "/mês"}. ${customerType === "DIRECT" ? "Seu teste gratuito é de 3 horas a partir do cadastro." : `${selected.trialDays || 7} dias grátis para testar.`}` : "Escolha um plano para continuar."}</p>
                </div>
                <Button disabled={loading || loadingPlans || !planCode} type="submit" size="lg" className="mt-4 w-full bg-orange-600 hover:bg-orange-500 sm:mt-0 sm:w-auto">{loading ? <><Loader2 className="mr-2 animate-spin" size={18} /> Preparando...</> : <>{trialExpired ? "Selecionar plano e liberar" : "Selecionar plano e conectar"} <ArrowRight className="ml-2" size={18} /></>}</Button>
            </div>
        </form>
    </div></main>;
}
