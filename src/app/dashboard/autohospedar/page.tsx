"use client";

// Autohospedar / Gerar stack: o painel gera o pacote, o cliente hospeda
// na VPS dele. SaaS continua sendo instância gerenciada pela WooTech.
import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Server, Download, ShieldCheck, Cloud, HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { apiUrl } from "@/lib/api-base";

const brl = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PLANS = [
  { code: "mensal", label: "Mensal", priceCents: 16745, periodLabel: "mês" },
  { code: "semestral", label: "Semestral", priceCents: 85170, periodLabel: "semestre" },
  { code: "anual", label: "Anual", priceCents: 149940, periodLabel: "ano" },
];

interface Installation {
  id: string; status: string; company: string; email: string; plan: string;
  priceCents: number; domain: string; profile: string; maxInstances: number;
  maxUsers: number; expiresAt: string | null; version: string | null;
  lastHeartbeatAt: string | null; downloadAvailable: boolean;
  reportedInstances: number | null; overLimit: boolean;
}

export default function AutohospedarPage() {
  const [form, setForm] = useState({
    plan: "anual", domain: "", email: "", company: "",
    maxInstances: "5", maxUsers: "10", profile: "recomendado",
    mode: "dados-cliente", dbHost: "", dbName: "woohub",
    minioEndpoint: "", minioBucket: "woohub-arquivos",
  });
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/self-host");
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.data) setInstallations(body.data.installations ?? []);
    } catch { /* mantém lista */ } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function generate() {
    setGenerating(true); setDownloadUrl(null);
    try {
      const res = await fetch("/api/self-host", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: form.plan, domain: form.domain.trim(), email: form.email.trim(),
          company: form.company.trim(), maxInstances: Number(form.maxInstances),
          maxUsers: Number(form.maxUsers), profile: form.profile, mode: form.mode,
          dbHost: form.dbHost.trim() || undefined, dbName: form.dbName.trim() || undefined,
          minioEndpoint: form.minioEndpoint.trim() || undefined,
          minioBucket: form.minioBucket.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error(body.message || "Não foi possível gerar a stack."); return; }
      setDownloadUrl(apiUrl(body.data.downloadUrl));
      toast.success("Pacote gerado. Baixe agora: link de uso único, válido por 15 minutos.");
      load();
    } catch { toast.error("Falha de rede ao gerar a stack."); }
    finally { setGenerating(false); }
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Server className="h-6 w-6 text-orange-600" /> Autohospedar / Gerar stack
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Aqui você gera a stack pronta para rodar <strong>no seu servidor</strong>. A WooTech
          não hospeda essa cópia: guardamos só a licença e o heartbeat de saúde. Suas
          conversas e dados ficam na sua VPS.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Cloud className="h-5 w-5" /> SaaS WooTech</CardTitle>
            <CardDescription>Instâncias gerenciadas por nós. Zero servidor para você cuidar.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Padrão para pequena empresa. Front no Cloudflare, back na nossa VPS, backup e atualização por nossa conta.
          </CardContent>
        </Card>
        <Card className="border-orange-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><HardDriveDownload className="h-5 w-5 text-orange-600" /> Dados do cliente <Badge>principal</Badge></CardTitle>
            <CardDescription>Compute, API e WhatsApp na WooTech; banco e MinIO seus. Não usamos nosso banco para os seus clientes.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Recomendado para agência e cliente sensível a dado: zero VPS para cuidar, dado na sua infra, licença limita as instâncias.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Server className="h-5 w-5" /> Autohospedado total <Badge variant="secondary">premium</Badge></CardTitle>
            <CardDescription>Você baixa a stack e instala na sua VPS, no seu domínio, com HTTPS automático.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-slate-600">
            Para quem exige o dado em casa. Setup {brl(127500)} na assinatura, mensalidade 30 dias depois.
            Custos de VPS, domínio e IA são seus.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Gerar minha stack</CardTitle>
          <CardDescription>Escolha plano, domínio e recursos. Cada licença limita quantas instâncias você pode criar: excluir libera vaga, parar não libera. O pacote traz compose, instalador, licença, backup, atualização e rollback.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((p) => (
              <button key={p.code} type="button" onClick={() => setForm((f) => ({ ...f, plan: p.code }))}
                className={`rounded-lg border p-4 text-left ${form.plan === p.code ? "border-orange-500 bg-orange-50" : "border-slate-200 bg-white"}`}>
                <div className="text-sm font-semibold">{p.label}</div>
                <div className="text-xl font-bold">{brl(p.priceCents)}<span className="text-xs font-normal text-slate-500"> /{p.periodLabel}</span></div>
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Select value={form.mode} onValueChange={(v) => setForm((f) => ({ ...f, mode: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="dados-cliente">Dados do cliente, compute WooTech (principal)</SelectItem>
                <SelectItem value="stack-cliente">Autohospedado total na minha VPS (premium)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.mode === "dados-cliente" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Host do seu Postgres/Supabase</Label>
                <Input value={form.dbHost} onChange={set("dbHost")} placeholder="db.suaempresa.com.br" />
              </div>
              <div className="space-y-1.5">
                <Label>Nome do banco</Label>
                <Input value={form.dbName} onChange={set("dbName")} placeholder="woohub" />
              </div>
              <div className="space-y-1.5">
                <Label>Endpoint do seu MinIO</Label>
                <Input value={form.minioEndpoint} onChange={set("minioEndpoint")} placeholder="https://arquivos.suaempresa.com.br" />
              </div>
              <div className="space-y-1.5">
                <Label>Bucket MinIO</Label>
                <Input value={form.minioBucket} onChange={set("minioBucket")} placeholder="woohub-arquivos" />
              </div>
              <p className="text-xs text-slate-500 sm:col-span-2">
                Sem senha aqui: credenciais entram depois pelo cofre seguro e ficam cifradas.
              </p>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Empresa</Label>
              <Input value={form.company} onChange={set("company")} placeholder="Sua empresa" />
            </div>
            <div className="space-y-1.5">
              <Label>E-mail do responsável</Label>
              <Input type="email" value={form.email} onChange={set("email")} placeholder="ti@suaempresa.com.br" />
            </div>
            <div className="space-y-1.5">
              <Label>Domínio onde vai rodar</Label>
              <Input value={form.domain} onChange={set("domain")} placeholder="hub.suaempresa.com.br" />
              <p className="text-xs text-slate-500">Aponte o DNS (A) para a sua VPS; o HTTPS é automático.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Perfil da VPS</Label>
              <Select value={form.profile} onValueChange={(v) => setForm((f) => ({ ...f, profile: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="essencial">Essencial — 2 vCPU / 4 GB</SelectItem>
                  <SelectItem value="recomendado">Recomendado — 4 vCPU / 8 GB</SelectItem>
                  <SelectItem value="escala">Escala — 8 vCPU / 16 GB</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Instâncias (números)</Label>
              <Input type="number" min={1} max={200} value={form.maxInstances} onChange={set("maxInstances")} />
            </div>
            <div className="space-y-1.5">
              <Label>Usuários</Label>
              <Input type="number" min={1} max={500} value={form.maxUsers} onChange={set("maxUsers")} />
            </div>
          </div>
          <Button onClick={generate} disabled={generating} className="w-full sm:w-auto">
            {generating ? "Gerando…" : form.mode === "dados-cliente" ? "Gerar pacote de conexão" : "Gerar stack para minha VPS"}
          </Button>
          {downloadUrl && (
            <div className="rounded-lg border border-green-300 bg-green-50 p-4 text-sm">
              <p className="font-semibold text-green-900">Pacote pronto.</p>
              <p className="text-green-800">Link de uso único, válido por 15 minutos. Não compartilhe: ele contém a sua licença.</p>
              <a href={downloadUrl} className="mt-2 inline-flex items-center gap-2 font-semibold text-green-900 underline">
                <Download className="h-4 w-4" /> Baixar pacote (.zip)
              </a>
            </div>
          )}
          <p className="flex items-start gap-2 text-xs text-slate-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            Nenhum segredo nosso vai no pacote. Os segredos da sua instalação são gerados na sua VPS pelo instalador.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Minhas instalações</CardTitle>
          <CardDescription>Licença, versão e último heartbeat. Sem conversa, sem dado do seu servidor.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? <p className="text-sm text-slate-500">Carregando…</p>
            : installations.length === 0 ? <p className="text-sm text-slate-500">Nenhuma stack gerada ainda.</p>
            : (
              <div className="space-y-3">
                {installations.map((i) => (
                  <div key={i.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                    <span className="font-semibold">{i.domain}</span>
                    <Badge variant="secondary">{i.plan}</Badge>
                    <Badge>{i.status}</Badge>
                    <span className="text-slate-500">{i.reportedInstances ?? "—"} de {i.maxInstances} instâncias · {i.maxUsers} usuários</span>
                    {i.overLimit && <Badge variant="destructive">acima do limite — upgrade necessário</Badge>}
                    <span className="text-slate-500">
                      {i.lastHeartbeatAt ? `heartbeat ${new Date(i.lastHeartbeatAt).toLocaleString("pt-BR")}` : "aguardando primeiro heartbeat"}
                    </span>
                    {i.version && <span className="text-slate-500">versão {i.version}</span>}
                  </div>
                ))}
              </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
