'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { Button } from "@/components/ui/button"
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Bot, ArrowRight, Loader2 } from "lucide-react";
import Link from 'next/link';

const formSchema = z.object({
    name: z.string().min(2, "Informe pelo menos 2 caracteres"),
    email: z.string().email("Informe um e-mail válido"),
    password: z.string()
        .min(8, "A senha deve ter no mínimo 8 caracteres")
        .regex(/[a-z]/, "Inclua ao menos uma letra minúscula")
        .regex(/[A-Z]/, "Inclua ao menos uma letra maiúscula")
        .regex(/[0-9]/, "Inclua ao menos um número"),
    confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
});

export default function RegisterPage() {
    const router = useRouter();
    const [error, setError] = useState<{ title: string; description: string; showAccessActions: boolean } | null>(null);
    const [success, setSuccess] = useState(false);
    const [loading, setLoading] = useState(false);

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            email: "",
            password: "",
            confirmPassword: ""
        },
    });

    async function onSubmit(values: z.infer<typeof formSchema>) {
        setLoading(true);
        setError(null);
        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: values.name.trim(),
                    email: values.email.trim().toLowerCase(),
                    password: values.password,
                }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const code = String(errorData.code || "");
                const raw = String(errorData.error || "");
                // Nunca exibir a mensagem crua da API (pode vir em inglês).
                if (response.status === 403 || code === "REGISTRATION_DISABLED" || /registration.*disabled/i.test(raw)) {
                    setError({
                        title: "Os cadastros estão temporariamente fechados",
                        description: "No momento não é possível criar uma conta nova por aqui. Se você já tem uma conta, entre com o seu e-mail. Esqueceu a senha? Fale com o suporte para recuperar o acesso.",
                        showAccessActions: true,
                    });
                } else if (response.status === 409 || code === "EMAIL_IN_USE" || /already exists/i.test(raw)) {
                    setError({
                        title: "Não foi possível concluir o cadastro",
                        description: "Se você já tiver uma conta com este e-mail, entre com a sua senha. Esqueceu a senha? Fale com o suporte para recuperar o acesso. Nenhuma conta duplicada foi criada.",
                        showAccessActions: true,
                    });
                } else if (response.status === 400) {
                    setError({
                        title: "Confira os dados informados",
                        description: "Verifique nome, e-mail e senha (mínimo de 8 caracteres, com letra maiúscula, minúscula e número) e tente novamente.",
                        showAccessActions: false,
                    });
                } else {
                    setError({
                        title: "Não foi possível concluir o cadastro",
                        description: "Ocorreu um erro inesperado. Tente novamente em alguns instantes. Se você já tem uma conta, entre com o seu e-mail.",
                        showAccessActions: true,
                    });
                }
                return;
            }

            setSuccess(true);
            setTimeout(() => {
                router.push('/auth/login?callbackUrl=%2Fonboarding');
            }, 1200);

        } catch {
            setError({
                title: "Não foi possível concluir o cadastro",
                description: "Verifique sua conexão e tente novamente. Se você já tem uma conta, entre com o seu e-mail.",
                showAccessActions: true,
            });
        } finally {
            setLoading(false);
        }
    }

    if (success) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-background relative overflow-hidden">
                <div className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-[40rem] h-[40rem] bg-primary/20 rounded-full blur-[120px] pointer-events-none" />
                <div className="glass-panel p-10 rounded-3xl flex flex-col items-center text-center max-w-sm animate-in zoom-in duration-500">
                    <div className="h-16 w-16 bg-sky-500 rounded-full flex items-center justify-center mb-6 shadow-lg shadow-sky-500/30">
                        <Bot className="h-8 w-8 text-white" />
                    </div>
                    <h2 className="text-2xl font-bold text-foreground mb-2">Cadastro realizado com sucesso!</h2>
                        <p className="text-muted-foreground">Redirecionando para o acesso e configuração inicial...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex items-center justify-center min-h-screen relative overflow-hidden bg-background py-12">
            {/* Background Orbs */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
                <div className="absolute top-0 right-0 translate-x-1/3 -translate-y-1/4 w-[40rem] h-[40rem] bg-sky-400/10 rounded-full blur-[120px]" />
                <div className="absolute bottom-0 left-0 -translate-x-1/4 translate-y-1/4 w-[30rem] h-[30rem] bg-primary/20 rounded-full blur-[100px]" />
            </div>

            <div className="relative z-10 w-full max-w-md p-4 animate-in fade-in zoom-in-95 duration-500">
                <div className="flex flex-col items-center mb-8">
                    <div className="relative flex h-16 w-16 mb-4 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-primary text-white shadow-lg shadow-primary/30">
                        <Bot className="h-8 w-8" />
                    </div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Criar conta</h1>
                    <p className="text-muted-foreground mt-2">Comece agora com a Woohub</p>
                </div>

                <div className="glass-panel rounded-3xl p-5 sm:p-8 shadow-2xl shadow-black/5 dark:shadow-black/40">
                    {error && (
                        <div role="alert" className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm animate-in shake duration-300">
                            <p className="font-semibold text-destructive">{error.title}</p>
                            <p className="mt-1 leading-relaxed text-foreground/80">{error.description}</p>
                            {error.showAccessActions && (
                                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                                    <Button asChild className="flex-1">
                                        <Link href="/auth/login">Entrar na minha conta</Link>
                                    </Button>
                                    <Button asChild variant="outline" className="flex-1 whitespace-normal h-auto min-h-10 py-2 text-center">
                                        <a href="mailto:suporte@woohub.app?subject=Recuperar%20acesso%20WooHub">Recuperar senha com o suporte</a>
                                    </Button>
                                </div>
                            )}
                        </div>
                    )}

                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-foreground/80">Nome completo</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="João Silva"
                                                className="h-12 px-4 rounded-xl bg-background/50 border-white/20 dark:border-white/10 focus-visible:ring-primary/50 transition-all font-medium"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="email"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-foreground/80">E-mail</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="nome@exemplo.com"
                                                className="h-12 px-4 rounded-xl bg-background/50 border-white/20 dark:border-white/10 focus-visible:ring-primary/50 transition-all font-medium"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="password"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-foreground/80">Senha</FormLabel>
                                        <FormControl>
                                            <Input
                                                type="password"
                                                placeholder="••••••••"
                                                className="h-12 px-4 rounded-xl bg-background/50 border-white/20 dark:border-white/10 focus-visible:ring-primary/50 transition-all font-medium"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="confirmPassword"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-foreground/80">Confirmar senha</FormLabel>
                                        <FormControl>
                                            <Input
                                                type="password"
                                                placeholder="••••••••"
                                                className="h-12 px-4 rounded-xl bg-background/50 border-white/20 dark:border-white/10 focus-visible:ring-primary/50 transition-all font-medium"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <Button
                                type="submit"
                                size="lg"
                                className="w-full h-12 rounded-xl text-base shadow-lg shadow-primary/20 hover:shadow-primary/30 mt-4"
                                disabled={loading}
                            >
                                {loading ? (
                                    <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Criando conta...</>
                                ) : (
                                    <>Cadastrar <ArrowRight className="ml-2 h-5 w-5" /></>
                                )}
                            </Button>
                        </form>
                    </Form>

                    <div className="mt-6 text-xs text-center text-muted-foreground leading-relaxed">
                        Ao se cadastrar, você concorda com nossos <Link href="/terms" className="underline hover:text-foreground">Termos de Uso</Link> e <Link href="/privacy" className="underline hover:text-foreground">Política de Privacidade</Link>.
                    </div>
                </div>

                <div className="mt-8 text-center text-sm text-muted-foreground">
                    Já tem uma conta?{" "}
                    <Link href="/auth/login" className="font-semibold text-primary hover:text-primary/80 transition-colors">
                        Entrar
                    </Link>
                </div>
            </div>
        </div>
    );
}
