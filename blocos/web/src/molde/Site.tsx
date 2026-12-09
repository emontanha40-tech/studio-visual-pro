import { useEffect, useState, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { BlurFade } from '@/components/ui/blur-fade';
import { Marquee } from '@/components/ui/marquee';
import { Spotlight } from '@/components/ui/spotlight';
import { cn } from '@/lib/utils';
import type { Conteudo, Variante } from './tipos';

const CURVA = 'ease-[cubic-bezier(0.16,1,0.3,1)]';
const TEMAS: Record<Exclude<Variante, 'catalogo'>, { fundo: string; texto: string; suave: string; cartao: string; titulo: string; acento: 'corNoEscuro' | 'corNoClaro' }> = {
  vitrine: { fundo: 'bg-[#0a0b0f]', texto: 'text-[#f5f3ee]', suave: 'text-neutral-300', cartao: 'bg-white/[0.07] border-white/15', titulo: 'font-sans', acento: 'corNoEscuro' },
  cinematico: { fundo: 'bg-neutral-950', texto: 'text-neutral-50', suave: 'text-neutral-300', cartao: 'bg-white/[0.06] border-white/15', titulo: 'font-sans', acento: 'corNoEscuro' },
  luz: { fundo: 'bg-[#faf6ef]', texto: 'text-neutral-900', suave: 'text-neutral-700', cartao: 'bg-white border-neutral-200 shadow-sm', titulo: 'font-serif', acento: 'corNoClaro' },
  impacto: { fundo: 'bg-[#0b0b10]', texto: 'text-white', suave: 'text-neutral-200', cartao: 'bg-white/10 border-white/25', titulo: 'font-sans uppercase tracking-tight', acento: 'corNoEscuro' },
};

function Revela({ estatico, children, delay = 0, className }: { estatico: boolean; children: ReactNode; delay?: number; className?: string }) {
  return estatico ? <div className={className}>{children}</div> : <BlurFade delay={delay} inView blur="14px" duration={0.7} className={className}>{children}</BlurFade>;
}

export function Site({ c, variante, estatico }: { c: Conteudo; variante: Exclude<Variante, 'catalogo'>; estatico: boolean }) {
  const t = TEMAS[variante];
  const acento = c[t.acento];
  const [rolou, setRolou] = useState(false);
  const [progresso, setProgresso] = useState(0);
  useEffect(() => {
    const aoRolar = () => {
      setRolou(scrollY > 24);
      setProgresso(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
    };
    aoRolar();
    addEventListener('scroll', aoRolar, { passive: true });
    return () => removeEventListener('scroll', aoRolar);
  }, []);

  const quando = [c.data, c.horario].filter(Boolean).join(' · ');
  const mapa = c.endereco || c.local ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([c.local, c.endereco].filter(Boolean).join(', '))}` : '';
  const zap = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá! Quero saber mais sobre ${c.tema}.`)}` : '';
  const frase = [c.tema, c.data, c.local].filter(Boolean).join('   •   ');
  const botao = cn('inline-flex min-h-12 items-center justify-center rounded-xl px-6 font-bold transition-[transform,box-shadow] duration-[400ms] hover:-translate-y-0.5 active:translate-y-0 active:scale-[.98] focus-visible:outline-3 focus-visible:outline-offset-4', CURVA);
  const titulo = cn('text-balance font-extrabold', t.titulo);
  const entre = { lineHeight: 1.05 };
  const secao = 'mx-auto w-full max-w-5xl px-5 py-[clamp(56px,8vw,104px)]';

  return (
    <MotionConfig reducedMotion={estatico ? 'always' : 'user'}>
      <div className={cn('min-h-screen overflow-x-hidden', t.fundo, t.texto)} style={{ ['--acento' as string]: acento, ['--cor' as string]: c.cor }}>
        <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-black">Ir para o conteúdo</a>
        <div aria-hidden className="fixed top-0 left-0 z-40 h-[3px] w-full origin-left" style={{ background: acento, transform: `scaleX(${progresso})` }} />
        <header className={cn('fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 px-5 backdrop-blur-[16px] backdrop-saturate-150 transition-[padding,background,box-shadow] duration-500', CURVA, rolou ? 'py-2 shadow-lg' : 'py-4', variante === 'luz' ? 'bg-[#faf6ef]/80' : 'bg-black/40')}>
          <strong className="truncate text-sm tracking-wide">{c.igreja}</strong>
          {zap && <a href={zap} className={cn(botao, 'min-h-10 px-4 text-sm')} style={{ background: c.cor, color: c.corTexto }}>Falar no WhatsApp</a>}
        </header>

        <main id="conteudo">
          <section className="relative isolate flex min-h-[92vh] items-center overflow-hidden pt-24 pb-12">
            {variante === 'vitrine' && c.imagem && <img aria-hidden alt="" src={`imagens/${c.imagem}`} className="absolute inset-[-60px] -z-20 h-[calc(100%+120px)] w-[calc(100%+120px)] max-w-none object-cover opacity-70 blur-[46px] saturate-[1.2]" />}
            {variante === 'vitrine' && <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(10,11,15,.9),rgba(10,11,15,.45)),linear-gradient(0deg,#0a0b0f,transparent_40%)]" />}
            {variante === 'cinematico' && <Spotlight className="-top-40 left-0 md:-top-20 md:left-60" fill={acento} />}
            {variante === 'impacto' && <div aria-hidden className="absolute inset-0 -z-10 opacity-40" style={{ background: `radial-gradient(60% 60% at 80% 10%, ${c.cor}, transparent)` }} />}
            <div className={cn('mx-auto grid w-full max-w-6xl items-center gap-10 px-5', c.imagem ? 'md:grid-cols-[1.1fr_1fr]' : 'text-center')}>
              <div className="min-w-0">
                <Revela estatico={estatico}><p className="mb-3 font-bold" style={{ color: acento }}>{quando || c.igreja}</p></Revela>
                <Revela estatico={estatico} delay={0.13}><h1 style={entre} className={cn(titulo, 'text-[clamp(2.4rem,7vw,5.5rem)]')}>{c.tema}</h1></Revela>
                {c.subtitulo && <Revela estatico={estatico} delay={0.26}><p className={cn('mt-5 max-w-[46ch] text-pretty text-lg', t.suave, !c.imagem && 'mx-auto')}>{c.subtitulo}</p></Revela>}
                <Revela estatico={estatico} delay={0.39} className={cn('mt-8 flex flex-wrap gap-3', !c.imagem && 'justify-center')}>
                  {zap && <a href={zap} className={botao} style={{ background: c.cor, color: c.corTexto, boxShadow: `0 10px 34px -10px ${c.cor}` }}>Quero participar</a>}
                  {mapa && <a href={mapa} className={cn(botao, 'border', t.cartao)}>Como chegar</a>}
                </Revela>
              </div>
              {c.imagem && (
                <Revela estatico={estatico} delay={0.2}>
                  <img src={`imagens/${c.imagem}`} alt={`Arte de ${c.tema}`} className="mx-auto max-h-[72vh] w-auto max-w-full rounded-2xl shadow-2xl" />
                </Revela>
              )}
            </div>
          </section>

          {frase && (
            <div aria-hidden className={cn('border-y py-4 text-lg font-bold', t.cartao)}>
              <Marquee pauseOnHover className="[--duration:28s]"><span className="mx-6 whitespace-pre">{frase}   •</span></Marquee>
            </div>
          )}

          {(c.texto || c.versiculo) && (
            <section className={secao}>
              <Revela estatico={estatico}>
                {c.texto?.split(/\n{2,}/).map((p, i) => <p key={i} className={cn('mb-5 max-w-[62ch] text-pretty text-lg leading-relaxed', t.suave)}>{p}</p>)}
                {c.versiculo && <blockquote className={cn('mt-8 border-l-4 pl-5 text-xl italic', t.titulo)} style={{ borderColor: acento }}>{c.versiculo}</blockquote>}
              </Revela>
            </section>
          )}

          {(quando || c.local || c.endereco) && (
            <section className={secao} aria-labelledby="onde">
              <Revela estatico={estatico}>
                <h2 style={entre} id="onde" className={cn(titulo, 'mb-6 text-[clamp(1.8rem,4vw,3rem)]')}>Quando e onde</h2>
                <div className={cn('grid gap-4 rounded-2xl border p-6 md:grid-cols-2', t.cartao)}>
                  {quando && <div><p className={cn('text-sm', t.suave)}>Quando</p><p className="text-2xl font-bold">{quando}</p></div>}
                  {(c.local || c.endereco) && <div><p className={cn('text-sm', t.suave)}>Onde</p><p className="text-2xl font-bold">{c.local}</p>{c.endereco && <p className={t.suave}>{c.endereco}</p>}</div>}
                </div>
                {mapa && <a href={mapa} className={cn(botao, 'mt-5 border', t.cartao)}>Abrir no mapa</a>}
              </Revela>
            </section>
          )}

          {c.programacao.length > 0 && (
            <section className={secao} aria-labelledby="prog">
              <h2 style={entre} id="prog" className={cn(titulo, 'mb-8 text-[clamp(1.8rem,4vw,3rem)]')}>Programação</h2>
              <ol className={variante === 'vitrine' ? '-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4' : 'grid gap-4'}>
                {c.programacao.map((p, i) => (
                  <li key={i}><Revela estatico={estatico} delay={0.05 * i}>
                    <div className={cn('rounded-2xl border p-5', t.cartao, variante === 'vitrine' ? 'flex min-h-48 w-[min(78vw,280px)] shrink-0 snap-start flex-col justify-end gap-1 transition-transform duration-500 hover:-translate-y-1.5 hover:scale-[1.03]' : 'grid gap-1 md:grid-cols-[170px_1fr] md:gap-6', CURVA)}>
                      <p className="font-bold" style={{ color: acento }}>{p.quando}</p>
                      <div><h3 className="text-xl font-bold">{p.titulo}</h3>{p.detalhe && <p className={t.suave}>{p.detalhe}</p>}</div>
                    </div>
                  </Revela></li>
                ))}
              </ol>
            </section>
          )}

          {c.perguntas.length > 0 && (
            <section className={secao} aria-labelledby="duv">
              <h2 style={entre} id="duv" className={cn(titulo, 'mb-8 text-[clamp(1.8rem,4vw,3rem)]')}>Perguntas frequentes</h2>
              <div className="grid gap-3">
                {c.perguntas.map((q, i) => (
                  <details key={i} className={cn('group rounded-xl border p-5', t.cartao)}>
                    <summary className="cursor-pointer text-lg font-bold focus-visible:outline-3 focus-visible:outline-offset-4">{q.p}</summary>
                    <p className={cn('mt-3', t.suave)}>{q.r}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {zap && (
            <section className={cn(secao, 'text-center')}>
              <Revela estatico={estatico}>
                <h2 className={cn(titulo, 'mb-6 text-[clamp(1.8rem,4vw,3rem)]')}>Venha com a gente</h2>
                <a href={zap} className={botao} style={{ background: c.cor, color: c.corTexto, boxShadow: `0 10px 34px -10px ${c.cor}` }}>Falar no WhatsApp</a>
              </Revela>
            </section>
          )}
        </main>
        <footer className={cn('px-5 py-10 text-center text-sm', t.suave)}>{c.igreja}</footer>
      </div>
    </MotionConfig>
  );
}
