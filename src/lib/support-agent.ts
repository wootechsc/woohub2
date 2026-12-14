// Agente de suporte 24h do WooHub.
// 1) Triagem determinística com conhecimento do produto (QR, desconexão, API,
//    MCP, planos) — resolve na hora o que é operacional.
// 2) IA opcional via env OpenAI-compatível (SUPPORT_AI_BASE_URL/KEY/MODEL,
//    ex.: FreeLLM) para o restante.
// 3) Sem resolução (cliente pede humano, diz que não resolveu, tema sensível
//    ou agente sem confiança 2x) => escala para a equipe em tempo real.

export interface SupportContext {
    instances?: Array<{ name: string; status: string; connectLink?: string }>;
    clientName?: string | null;
}

export interface AgentReply {
    body: string;
    escalate: boolean;
    confident: boolean;
    topic: string;
}

const norm = (s: string) =>
    s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const WANTS_HUMAN = /(humano|atendente|pessoa de verdade|falar com (alguem|a equipe|o suporte)|escala|gerente|responsavel)/;
const NOT_RESOLVED = /(nao resolveu|nao funcionou|continua (com erro|sem|caindo|desconect)|ainda (nao|esta)|mesmo erro|nao deu certo|sem sucesso)/;
const SENSITIVE = /(reembolso|estorno|chargeback|processo|advogad|juridic|lgpd|vazamento|hacke|invad|fraude|cobranca indevida|cancelar (minha )?assinatura)/;

export function shouldEscalate(message: string, agentTurns: number, lowConfidenceCount: number): boolean {
    const text = norm(message);
    if (WANTS_HUMAN.test(text) || SENSITIVE.test(text)) return true;
    if (NOT_RESOLVED.test(text) && agentTurns >= 1) return true;
    if (lowConfidenceCount >= 2) return true;
    return false;
}

function instanceBlock(ctx: SupportContext): string {
    if (!ctx.instances?.length) return "";
    const lines = ctx.instances.map((i) => {
        const state = i.status === "CONNECTED" ? "conectada ✅" : `desconectada (${i.status}) ⚠️`;
        const link = i.status !== "CONNECTED" && i.connectLink ? `\n  Reconectar sem entrar no painel: ${i.connectLink}` : "";
        return `• ${i.name}: ${state}${link}`;
    });
    return `\n\nSuas instâncias agora:\n${lines.join("\n")}`;
}

export function ruleBasedReply(message: string, ctx: SupportContext = {}): AgentReply | null {
    const text = norm(message);
    const has = (...words: string[]) => words.some((w) => text.includes(w));

    if (has("qr", "escanear", "conectar", "reconectar", "desconect", "caiu", "offline", "nao conecta")) {
        return {
            topic: "conexao",
            confident: true,
            escalate: false,
            body:
                `Vamos reconectar agora. Abra o link de conexão da instância (enviado por e-mail/WhatsApp) ou, no painel, Instâncias > sua instância. Na página do link, se o QR Code expirar, toque em "Gerar novo QR Code".\n\nNo celular do número: WhatsApp > Configurações > Aparelhos conectados > Conectar aparelho > aponte para o QR Code. Em poucos segundos o status vira "Conectado".` +
                instanceBlock(ctx) +
                `\n\nSe aparecer "número divergente", o QR foi escaneado com outro número — escaneie com o número cadastrado da instância. Conseguiu conectar? Se não, me diga o que aparece na tela que eu escalo para a equipe na hora.`,
        };
    }
    if (has("api", "chave", "token", "401", "403", "forbidden", "unauthorized")) {
        return {
            topic: "api",
            confident: true,
            escalate: false,
            body: `Para a API: crie a chave em Chaves de API no painel (ela aparece uma única vez — copie na hora) e envie no cabeçalho Authorization: Bearer SUA_CHAVE para https://api.wootech.com.br. Erro 401 = chave ausente/errada; 403 = chave sem permissão para aquela ação ou conta sem empresa vinculada. Teste rápido: GET /api/v1/me com a chave deve retornar sua conta. Qual erro exato você está recebendo?`,
        };
    }
    if (has("mcp", "claude", "chatgpt", "cursor", "codex", "gemini")) {
        return {
            topic: "mcp",
            confident: true,
            escalate: false,
            body: `Nosso MCP fica em https://mcp.wootech.com.br/mcp e autentica com a mesma chave de API (Authorization: Bearer SUA_CHAVE), criada em Chaves de API no painel. Funciona com Claude, Codex, Cursor, Gemini e demais clientes MCP via HTTP ou stdio. No ChatGPT web é preciso OAuth — se for o seu caso, me avise que escalo para a equipe te orientar. Em qual ferramenta você está conectando?`,
        };
    }
    if (has("plano", "preco", "valor", "assinatura", "trial", "teste", "pagar", "pagamento", "pix", "boleto", "fatura")) {
        return {
            topic: "planos",
            confident: true,
            escalate: false,
            body: `Contas novas têm 3 horas de teste gratuito a partir do cadastro; depois é só selecionar um plano no painel (Starter R$ 28,50/mês até 2 instâncias, Pro R$ 103,50/mês, Enterprise R$ 146,25/mês) para continuar sem perder nada. O pagamento e as faturas ficam em Planos e cobrança no painel. Quer que eu te ajude a escolher o plano pela quantidade de números?`,
        };
    }
    if (has("mensagem", "enviar", "nao envia", "nao chega", "webhook", "receber")) {
        return {
            topic: "mensagens",
            confident: true,
            escalate: false,
            body:
                `Primeiro confira se a instância está conectada — desconectada, nada envia nem recebe.` +
                instanceBlock(ctx) +
                `\n\nConectada e mesmo assim falhando? Confira: número com DDI+DDD (ex.: 5548999999999), chave de API válida e, para recebimento, o webhook cadastrado respondendo 200. Me mande o erro retornado (código e mensagem) que eu aponto a causa.`,
        };
    }
    if (has("senha", "login", "entrar", "acesso", "esqueci")) {
        return {
            topic: "acesso",
            confident: true,
            escalate: false,
            body: `Para entrar: hub.wootech.com.br com seu e-mail e senha. Logado, a troca de senha fica em "Minha conta e senha" no menu. Se não consegue entrar de jeito nenhum, me diga o e-mail da conta que escalo para a equipe resetar com segurança (nunca passe sua senha aqui).`,
        };
    }
    if (has("ola", "oi", "bom dia", "boa tarde", "boa noite", "ajuda", "suporte")) {
        return {
            topic: "saudacao",
            confident: true,
            escalate: false,
            body: `Olá${ctx.clientName ? `, ${ctx.clientName}` : ""}! Sou o agente de suporte WooTech, 24 horas. Resolvo na hora conexão/QR Code, instância desconectada, API, MCP e planos — e se eu não resolver, escalo para a equipe em tempo real. O que está acontecendo?`,
        };
    }
    return null;
}

async function aiReply(message: string, history: Array<{ author: string; body: string }>): Promise<string | null> {
    const base = process.env.SUPPORT_AI_BASE_URL;
    const key = process.env.SUPPORT_AI_KEY;
    const model = process.env.SUPPORT_AI_MODEL;
    if (!base || !key || !model) return null;
    try {
        const response = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            signal: AbortSignal.timeout(20_000),
            body: JSON.stringify({
                model,
                temperature: 0.3,
                messages: [
                    {
                        role: "system",
                        content:
                            "Você é o agente de suporte 24h do WooHub (API de WhatsApp da WooTech). Responda em português, curto e prático, só sobre WooHub/WhatsApp/API/MCP/planos. Nunca peça senha ou chave. Se não souber ou for tema financeiro/jurídico, diga que vai escalar para a equipe.",
                    },
                    ...history.slice(-8).map((m) => ({
                        role: m.author === "CLIENT" ? "user" : "assistant",
                        content: m.body,
                    })),
                    { role: "user", content: message },
                ],
            }),
        });
        if (!response.ok) return null;
        const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
        return data.choices?.[0]?.message?.content?.trim() || null;
    } catch {
        return null;
    }
}

export async function agentReply(
    message: string,
    input: { agentTurns: number; lowConfidenceCount: number; history: Array<{ author: string; body: string }>; context?: SupportContext },
): Promise<AgentReply> {
    if (shouldEscalate(message, input.agentTurns, input.lowConfidenceCount)) {
        return {
            topic: "escalado",
            confident: true,
            escalate: true,
            body: "Entendido — estou escalando seu chamado para a nossa equipe agora. Um especialista vai assumir esta conversa em tempo real e te responder por aqui. Se puder, deixe o máximo de detalhes (instância, erro, horário) que já adianta o atendimento.",
        };
    }
    const ruled = ruleBasedReply(message, input.context);
    if (ruled) return ruled;
    const ai = await aiReply(message, input.history);
    if (ai) return { topic: "ia", confident: true, escalate: false, body: ai };
    const escalate = input.lowConfidenceCount + 1 >= 2;
    return {
        topic: "desconhecido",
        confident: false,
        escalate,
        body: escalate
            ? "Não consegui resolver por aqui — escalando para a nossa equipe agora. Um especialista assume esta conversa em tempo real."
            : "Quero te ajudar certo: o problema é com conexão/QR Code, envio de mensagens, API/MCP, planos/pagamento ou acesso à conta? Me conte um pouco mais (qual instância e qual erro aparece) que eu resolvo — ou escalo para a equipe.",
    };
}
