// Cliente HTTP do chat/autorrespostas — substitui as Server Actions
// (dashboard/chat/actions.ts e dashboard/autoreply/actions.ts) para o painel
// poder rodar como front estático (Cloudflare Pages) contra a API na VPS.
// Mesmas assinaturas e retornos das actions; autorização continua no back.
async function jsonOrThrow(res: Response): Promise<any> {
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.status === false) {
        throw new Error(body?.message || body?.error || `HTTP ${res.status}`);
    }
    return body;
}

export async function getChatsStatus(
    sessionId: string,
    limit = 50,
    before?: string,
    search?: string
) {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (before) qs.set("before", before);
    if (search) qs.set("search", search);
    const body = await jsonOrThrow(
        await fetch(`/api/chat/${encodeURIComponent(sessionId)}?${qs.toString()}`)
    );
    return body.data ?? [];
}

export async function getChatMessages(
    sessionId: string,
    jid: string,
    limit = 50,
    before?: string
) {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (before) qs.set("before", before);
    const body = await jsonOrThrow(
        await fetch(
            `/api/chat/${encodeURIComponent(sessionId)}/${encodeURIComponent(jid)}?${qs.toString()}`
        )
    );
    const messages = (body.data ?? []).map((msg: any) => ({
        ...msg,
        timestamp:
            msg.timestamp instanceof Date ? msg.timestamp.toISOString() : String(msg.timestamp),
    }));
    // API atual (sem paginação no back) devolve até 100; hasMore do back novo
    // quando presente, senão infere pelo tamanho da página pedida.
    const hasMore = typeof body.hasMore === "boolean" ? body.hasMore : messages.length >= limit;
    return { messages, hasMore };
}

export async function sendChatMessage(
    sessionId: string,
    jid: string,
    text: string,
    quotedMessageId?: string
) {
    await jsonOrThrow(
        await fetch(
            `/api/messages/${encodeURIComponent(sessionId)}/${encodeURIComponent(jid)}/send`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: text, quotedMessageId }),
            }
        )
    );
    return { success: true };
}

export async function sendMediaMessage(formData: FormData) {
    const sessionId = formData.get("sessionId") as string;
    const jid = formData.get("jid") as string;
    if (!sessionId || !jid) throw new Error("Missing required fields");
    await jsonOrThrow(
        await fetch(
            `/api/messages/${encodeURIComponent(sessionId)}/${encodeURIComponent(jid)}/media`,
            { method: "POST", body: formData }
        )
    );
    return { success: true };
}

export async function getAutoReplies(sessionId: string) {
    const body = await jsonOrThrow(
        await fetch(`/api/autoreplies/${encodeURIComponent(sessionId)}`)
    );
    return body.data ?? [];
}

export async function createAutoReply(sessionId: string, data: any) {
    const body = await jsonOrThrow(
        await fetch(`/api/autoreplies/${encodeURIComponent(sessionId)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        })
    );
    return body.data;
}

export async function deleteAutoReply(sessionId: string, ruleId: string) {
    await jsonOrThrow(
        await fetch(
            `/api/autoreplies/${encodeURIComponent(sessionId)}/${encodeURIComponent(ruleId)}`,
            { method: "DELETE" }
        )
    );
    return { success: true };
}

export async function updateAutoReply(sessionId: string, ruleId: string, data: any) {
    const body = await jsonOrThrow(
        await fetch(
            `/api/autoreplies/${encodeURIComponent(sessionId)}/${encodeURIComponent(ruleId)}`,
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            }
        )
    );
    return body.data;
}
