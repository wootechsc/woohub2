"use client";

import Link from "next/link";
import { Bot, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const MCP_URL = "https://mcp.wootech.com.br/mcp";
const API_URL = "https://api.wootech.com.br/api/v1";

const TOOLS = [
    "woohub_uso", "listar_instancias", "consultar_instancia", "criar_instancia",
    "excluir_instancia", "conectar_instancia", "desconectar_instancia",
    "obter_qr_code", "gerar_codigo_pareamento", "acao_instancia",
    "enviar_mensagem", "historico_mensagens", "status_mensagem",
    "listar_contatos", "listar_webhooks", "consultar_webhook",
    "criar_webhook", "atualizar_webhook", "excluir_webhook", "logs_webhook",
];

const CONFIG = `{
  "mcpServers": {
    "woohub": {
      "url": "${MCP_URL}",
      "headers": { "Authorization": "Bearer SUA_CHAVE_DE_API" }
    }
  }
}`;

async function copy(text: string, label: string) {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(`${label} copiado`);
    } catch {
        toast.error("Não foi possível copiar");
    }
}

export default function MegaAdminMcpPage() {
    return (
        <main className="space-y-6">
            <div>
                <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
                    <Bot className="h-6 w-6 text-orange-600" /> MCP WooHub
                </h1>
                <p className="mt-1 text-sm text-slate-500">
                    Servidor MCP oficial para conectar IAs (Muse, Cursor, Codex e outros clientes MCP)
                    às instâncias WhatsApp. O login é pela sua chave de API, no cabeçalho Bearer.
                </p>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">1. Crie sua chave de API</CardTitle>
                        <CardDescription>
                            Todas as funções estão liberadas para o Mega Admin. A chave é mostrada uma única vez.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Link href="/dashboard/api-keys">
                            <Button className="gap-2"><KeyRound className="h-4 w-4" /> Criar chave de API</Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">2. Endereços</CardTitle>
                        <CardDescription>MCP (Streamable HTTP) e API pública v1.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        {[["MCP", MCP_URL], ["API", API_URL]].map(([label, url]) => (
                            <div key={label} className="flex items-center justify-between gap-3">
                                <code className="min-w-0 truncate rounded bg-slate-100 px-2 py-1 font-mono text-xs">{url}</code>
                                <Button variant="outline" size="sm" className="shrink-0 gap-1" onClick={() => copy(url, label)}>
                                    <Copy className="h-3.5 w-3.5" /> Copiar
                                </Button>
                            </div>
                        ))}
                        <p className="text-xs text-slate-500">
                            Autenticação: <code className="font-mono">Authorization: Bearer SUA_CHAVE_DE_API</code>
                        </p>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">3. Configuração no cliente de IA</CardTitle>
                    <CardDescription>Troque SUA_CHAVE_DE_API pela chave criada no passo 1. Nunca compartilhe a chave.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">{CONFIG}</pre>
                    <Button variant="outline" size="sm" className="gap-1" onClick={() => copy(CONFIG, "Configuração")}>
                        <Copy className="h-3.5 w-3.5" /> Copiar configuração
                    </Button>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Ferramentas disponíveis ({TOOLS.length})</CardTitle>
                    <CardDescription>Uso, instâncias, QR/código de pareamento, mensagens, contatos e webhooks.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-wrap gap-2">
                        {TOOLS.map((tool) => (
                            <code key={tool} className="rounded-full bg-orange-50 px-2.5 py-1 font-mono text-xs text-orange-800">{tool}</code>
                        ))}
                    </div>
                </CardContent>
            </Card>
        </main>
    );
}
