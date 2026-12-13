// Export estático (Pages): gera uma página-curinga "_"; o valor real do
// parâmetro vem do pathname no cliente e o _redirects do Pages reescreve
// qualquer valor para esta página. No monolito, generateStaticParams é
// ignorado para rotas dinâmicas sob demanda.
export function generateStaticParams() {
    return [{ sessionId: "_" }];
}

export default function SegmentLayout({ children }: { children: React.ReactNode }) {
    return children;
}
