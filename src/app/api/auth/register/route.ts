import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "@/lib/security/password";
import { newTrial3h } from "@/lib/trial";

const registerSchema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: passwordSchema,
});

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const parsed = registerSchema.parse(body);
        const email = parsed.email.trim().toLowerCase();
        const name = parsed.name.trim();
        const { password } = parsed;

        // Check if registration is enabled
        const systemConfig = await prisma.systemConfig.findUnique({ where: { id: "default" } });
        // @ts-ignore
        if (systemConfig && systemConfig.enableRegistration === false) {
            return NextResponse.json(
                { code: "REGISTRATION_DISABLED", error: "Os cadastros estão temporariamente fechados. Se você já tem uma conta, entre com o seu e-mail." },
                { status: 403 }
            );
        }

        // Check if user already exists
        const existingUser = await prisma.user.findFirst({
            where: { email: { equals: email, mode: "insensitive" } },
        });

        if (existingUser) {
            return NextResponse.json(
                { code: "EMAIL_IN_USE", error: "Não foi possível concluir o cadastro. Se você já tiver uma conta com este e-mail, entre com a sua senha." },
                { status: 409 }
            );
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create the user
        const newUser = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
            },
        });

        // Every user starts with their own company (tenant) and an OWNER membership.
        const { ensureTenantForUser } = await import("@/lib/access");
        const tenant = await ensureTenantForUser({
            id: newUser.id,
            email: newUser.email,
            name: newUser.name,
            role: newUser.role,
        });

        // Conta teste de 3h: nasce no cadastro, sem plano selecionado.
        // Contas existentes não têm o marcador e não são afetadas.
        const trial3h = newTrial3h();
        const tenantRow = await prisma.tenant.findUnique({ where: { id: tenant.tenantId }, select: { features: true } });
        const prevFeatures = (tenantRow?.features && typeof tenantRow.features === "object" && !Array.isArray(tenantRow.features))
            ? tenantRow.features as Record<string, unknown> : {};
        await prisma.tenant.update({
            where: { id: tenant.tenantId },
            data: { features: { ...prevFeatures, trial3h: { ...trial3h } } },
        });

        await prisma.auditLog.create({
            data: {
                tenantId: tenant.tenantId,
                actorUserId: newUser.id,
                actorLabel: newUser.email,
                actorType: "USER",
                action: "auth.register",
                resource: "user",
                resourceId: newUser.id,
            },
        });

        return NextResponse.json({
            success: true,
            message: "Cadastro realizado com sucesso. Você tem 3 horas de teste gratuito para conectar seu número e conhecer a plataforma.",
            trialEndsAt: trial3h.endsAt,
            user: { id: newUser.id, name: newUser.name, email: newUser.email },
        });
    } catch (error: any) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { code: "INVALID_DATA", error: "Confira os dados informados e tente novamente." },
                { status: 400 }
            );
        }

        console.error("Registration error:", error);
        return NextResponse.json(
            { code: "INTERNAL_ERROR", error: "Não foi possível concluir o cadastro. Tente novamente em alguns instantes." },
            { status: 500 }
        );
    }
}
