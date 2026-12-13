// Tipos de evento de webhook — módulo puro (sem Prisma) p/ o front estático.
export const WEBHOOK_EVENT_TYPES = [
    "message.received",
    "message.sent",
    "message.status",
    "connection.update",
    "group.update",
    "contact.update",
    "status.update",
    "group.participant",
    "message.deleted",
    "message.edited",
    "test",
] as const;

export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];
