"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Server, ShieldCheck, Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-base";
import { filterOnboardingPlans } from "@/lib/onboarding";

type Plan = { id: string; code: string; name: string; description?: string | null; priceCents: number; period?: string; maxInstances: number; maxUsers: number; trialDays?: number; commercialMode?: string | null; resellerId?: string | null; sort?: number | null; status?: string };
type Check = { label: string; configured: boolean; reachable: boolean; status: number | null; message: string };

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

    useEffect(() => {
        let cancelled = false;
        setLoadingPlans(true);
        setPlansError("");
        fetch(apiUrl(`/api/plans?customerType=${customerType}`), { credentials: "include" })
            .then(async (response) => {
                const body = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(body.message || "Não foi possível carregar os planos");
                return body;
            })
            .then((body) => { if (!cancelled) setPlans(body.data ?? []); })
            .catch((error) => {
                if (cancelled) return;
                setPlans([]);
                setPlansError(error instanceof Error ? error.message : "Não foi possível carregar os planos");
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
        }
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        setLoading(true);
        setChecks([]);
        try {
            const response = await fetch(apiUrl("/api/onboarding"), { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerType, planCode, domain, supabaseUrl: customerType === "RESELLER" ? supabaseUrl : "", minioUrl: customerType === "RESELLER" ? minioUrl : "" }) });
            const body = await response.json();
            if (body.data?.checks) setChecks(body.data.checks);
            if (!response.ok) throw new Error(body.message || "Não foi possível concluir o onboarding");
            toast.success("Conta configurada com sucesso");
            setTimeout(() => router.push("/dashboard"), 700);
        } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao configurar a conta"); }
        finally { setLoading(false); }
    }

    return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900"><div className="mx-auto max-w-4xl">
        <div className="mb-8"><p className="text-sm font-bold uppercase tracking-widest text-orange-600">Woohub</p><h1 className="mt-2 text-3xl font-bold">Configure sua conta</h1><p className="mt-2 text-slate-600">{customerType === "DIRECT" ? "Escolha seu plano. A infraestrutura e o suporte são WooTech; você não configura banco nem armazenamento." : "Escolha o modelo comercial, seu plano e valide os serviços próprios da sua revenda."}</p></div>
        <form onSubmit={submit} className="space-y-6">
            <Card><CardHeader><CardTitle>1. Tipo de operação</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
                {[{ value: "DIRECT", title: "Cliente normal", text: "Infraestrutura e suporte WooTech. Sem configurar banco nem armazenamento." }, { value: "RESELLER", title: "Cliente revenda", text: "Operação white label com Supabase e MinIO próprios para seus clientes." }].map((item) => <button type="button" key={item.value} onClick={() => selectCustomerType(item.value as "DIRECT" | "RESELLER")} className={`rounded-xl border p-5 text-left transition ${customerType === item.value ? "border-orange-500 bg-orange-50 ring-2 ring-orange-200" : "border-slate-200 bg-white hover:border-orange-300"}`}><div className="flex items-center gap-3"><ShieldCheck className="text-orange-600" size={20} /><strong>{item.title}</strong></div><p className="mt-2 text-sm text-slate-600">{item.text}</p></button>)}
            </CardContent></Card>
            <Card><CardHeader><CardTitle>2. Plano inicial</CardTitle></CardHeader><CardContent>{loadingPlans ? <p className="text-sm text-slate-500">Carregando planos...</p> : <div className="grid gap-3 md:grid-cols-3">{visiblePlans.map((plan) => <button type="button" key={plan.id} onClick={() => setPlanCode(plan.code)} className={`rounded-xl border p-4 text-left ${planCode === plan.code ? "border-orange-500 bg-orange-50" : "border-slate-200"}`}><strong>{plan.name}</strong><p className="mt-1 text-xs text-slate-500">{plan.maxInstances} instância(s) · {plan.maxUsers} usuário(s)</p><p className="mt-3 font-bold text-orange-600">R$ {(plan.priceCents / 100).toFixed(2).replace(".", ",")}<span className="text-xs font-medium text-slate-500">{plan.period === "YEARLY" ? "/ano" : "/mês"} · teste grátis {plan.trialDays || 7} dias</span></p></button>)}</div>}{!loadingPlans && plansError && <div className="flex flex-wrap items-center gap-3 text-sm text-red-700"><p>{plansError}</p><Button type="button" variant="outline" size="sm" onClick={() => setPlansReload((value) => value + 1)}>Tentar novamente</Button></div>}{!loadingPlans && !plansError && visiblePlans.length === 0 && <p className="text-sm text-slate-600">Nenhum plano disponível para este tipo de operação no momento. Fale com o suporte WooTech.</p>}</CardContent></Card>
            <Card><CardHeader><CardTitle>{customerType === "DIRECT" ? "3. Operação WooTech" : "3. Domínio e serviços da revenda"}</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium">Domínio da operação<input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="app.suaempresa.com.br" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                {customerType === "DIRECT" ? (
                    <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900" data-testid="infraestrutura-wootech"><div className="flex gap-2"><ShieldCheck className="mt-0.5 shrink-0" size={18} /><span><strong>Infraestrutura WooTech.</strong> Banco, armazenamento e suporte ficam com a WooTech. Você só escolhe o plano e começa a operar.</span></div></div>
                ) : (<>
                    <label className="text-sm font-medium">URL do Supabase<input value={supabaseUrl} onChange={(e) => setSupabaseUrl(e.target.value)} placeholder="https://seu-projeto.supabase.co" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                    <label className="text-sm font-medium">URL do MinIO<input value={minioUrl} onChange={(e) => setMinioUrl(e.target.value)} placeholder="https://storage.suaempresa.com.br" className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm" /></label>
                    <div className="rounded-lg bg-slate-100 p-4 text-xs text-slate-600"><div className="flex gap-2"><Server size={16} /><span>Revenda usa Supabase e MinIO próprios. As URLs serão testadas no servidor Woohub; somente HTTP/HTTPS seguro, sem endereços internos.</span></div></div>
                </>)}
            </CardContent></Card>
            {checks.length > 0 && <Card><CardHeader><CardTitle>Resultado da validação</CardTitle></CardHeader><CardContent className="space-y-2">{checks.map((check) => <div key={check.label} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"><span className="flex items-center gap-2">{check.label === "Supabase" ? <Cloud size={16} /> : <Server size={16} />} {check.label}</span><span className={check.reachable || !check.configured ? "text-emerald-700" : "text-red-700"}>{check.message}{check.status ? ` (${check.status})` : ""}</span></div>)}</CardContent></Card>}
            <Button disabled={loading || loadingPlans || !planCode} type="submit" size="lg" className="w-full md:w-auto">{loading ? <><Loader2 className="mr-2 animate-spin" size={18} /> {customerType === "RESELLER" ? "Validando e configurando..." : "Configurando..."}</> : <>Concluir configuração <ArrowRight className="ml-2" size={18} /></>}</Button>
        </form>
    </div></main>;
}
