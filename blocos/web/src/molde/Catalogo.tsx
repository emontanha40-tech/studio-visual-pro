import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BlurFade } from '@/components/ui/blur-fade';
import { cn } from '@/lib/utils';
import type { Conteudo } from './tipos';

type Item = NonNullable<Conteudo['blocos']>[number]['itens'][number];
const estiloCapa = (hue: number) => ({ ['--h1' as string]: hue, ['--h2' as string]: (hue + 42) % 360 }) as CSSProperties;

function Capa({ item, viva = false }: { item: Item; viva?: boolean }) {
  return (
    <span className={cn('capa', viva && 'viva')} style={estiloCapa(item.hue)} aria-hidden>
      <span className="capa-forma" /><span className="capa-luz" /><span className="capa-letra">{item.titulo.charAt(0)}</span>
    </span>
  );
}

function Fila({ titulo, itens, onAbrir, estatico, indice, id }: { titulo: string; itens: Item[]; onAbrir: (i: Item, b: string) => void; estatico: boolean; indice: number; id: string }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [ativo, setAtivo] = useState(-1);
  const andar = (d: number) => trilho.current?.scrollBy({ left: d * trilho.current.clientWidth * 0.85 });
  // No celular não existe "passar o mouse": o cartaz mais central anima sozinho, como a prévia da Netflix.
  useEffect(() => {
    if (estatico || !matchMedia('(hover: none)').matches || !trilho.current) return;
    const cartazes = [...trilho.current.querySelectorAll<HTMLElement>('.cartaz')];
    const io = new IntersectionObserver((es) => {
      const e = es.filter((x) => x.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (e) setAtivo(cartazes.indexOf(e.target as HTMLElement));
    }, { root: trilho.current, threshold: [0.6, 0.9] });
    cartazes.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [estatico]);
  const conteudo = (
    <section id={id} aria-labelledby={`${id}-t`} className="cat-fila relative mt-2 scroll-mt-24">
      <h2 id={`${id}-t`} className="px-[clamp(16px,4vw,56px)] text-[clamp(1.1rem,2vw,1.5rem)] font-bold" style={{ lineHeight: 1.2 }}>{titulo}</h2>
      <button type="button" className="cat-seta e" aria-label={`Anteriores em ${titulo}`} onClick={() => andar(-1)}>‹</button>
      <button type="button" className="cat-seta d" aria-label={`Próximos em ${titulo}`} onClick={() => andar(1)}>‹</button>
      <div ref={trilho} className="cat-trilho" role="list">
        {itens.map((it, i) => (
          <div role="listitem" key={it.titulo} className="contents">
            <button type="button" className={cn('cartaz', ativo === i && 'ativa')} onClick={() => onAbrir(it, titulo)} aria-label={`${it.titulo}. ${it.subtitulo}. Abrir detalhes`}>
              <Capa item={it} />
              <span className="cartaz-info"><strong>{it.titulo}</strong><small>{it.subtitulo}</small></span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
  return estatico ? conteudo : <BlurFade inView blur="12px" duration={0.9} delay={0.05 * (indice % 3)} inViewMargin="-8% 0px">{conteudo}</BlurFade>;
}

export function Catalogo({ c, estatico }: { c: Conteudo; estatico: boolean }) {
  const blocos = c.blocos ?? [];
  const destaques = blocos.map((b) => ({ item: b.itens[0], bloco: b.titulo }));
  const [d, setD] = useState(0);
  const [aberto, setAberto] = useState<{ item: Item; bloco: string } | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const [rolou, setRolou] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const acento = c.corNoEscuro;

  useEffect(() => {
    const f = () => { setRolou(scrollY > 24); setProgresso(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)); };
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  useEffect(() => {
    if (estatico || destaques.length < 2 || aberto) return;
    const t = setInterval(() => setD((x) => (x + 1) % destaques.length), 8000);
    return () => clearInterval(t);
  }, [estatico, destaques.length, aberto]);
  useEffect(() => { const el = dialogo.current; if (!el) return; if (aberto && !el.open) el.showModal(); if (!aberto && el.open) el.close(); }, [aberto]);

  const atual = destaques[d];
  if (!atual) return null;
  const zap = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent('Olá! Quero saber mais sobre os kits.')}` : '';
  const botao = 'inline-flex min-h-12 items-center justify-center rounded-lg px-6 font-bold transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-[.98] focus-visible:outline-3 focus-visible:outline-offset-4';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0a0b0f] text-[#f5f3ee]" style={{ ['--acento' as string]: acento }}>
      <a href="#vitrine" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-black">Ir para os kits</a>
      <div aria-hidden className="fixed top-0 left-0 z-40 h-[3px] w-full origin-left" style={{ background: acento, transform: `scaleX(${progresso})` }} />
      <header className={cn('fixed inset-x-0 top-0 z-30 flex items-center gap-4 px-[clamp(16px,4vw,56px)] backdrop-blur-[16px] backdrop-saturate-150 transition-[padding,background,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]', rolou ? 'bg-[#0a0b0f]/85 py-2 shadow-lg' : 'bg-[#0a0b0f]/35 py-4')}>
        <strong className="shrink-0 tracking-wide">{c.igreja}</strong>
        <nav aria-label="Departamentos" className="hidden min-w-0 gap-5 text-sm text-neutral-300 md:flex">
          {blocos.map((b, i) => <a key={b.titulo} href={`#bloco-${i}`} className="rounded px-1 whitespace-nowrap hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2">{b.titulo}</a>)}
        </nav>
        {zap && <a href={zap} className={cn(botao, 'ml-auto min-h-10 px-4 text-sm')} style={{ background: c.cor, color: c.corTexto }}>Falar no WhatsApp</a>}
      </header>

      <main id="vitrine">
        <section className="relative isolate flex min-h-[min(86vh,820px)] items-center overflow-hidden pt-24 pb-28" aria-label="Destaque">
          <div key={`fundo-${d}`} aria-hidden className={cn('absolute inset-[-8%] -z-20 opacity-80 blur-[60px]', !estatico && 'cat-heroi-entra')} style={{ ...estiloCapa(atual.item.hue), background: 'radial-gradient(60% 70% at 70% 40%, hsl(var(--h2) 80% 40%), hsl(var(--h1) 70% 16%) 70%)' }} />
          <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(10,11,15,.88),rgba(10,11,15,.35)),linear-gradient(0deg,#0a0b0f,transparent_38%)]" />
          <div key={d} className={cn('mx-auto grid w-full max-w-7xl items-center gap-8 px-[clamp(16px,4vw,56px)] md:grid-cols-[1.15fr_1fr]', !estatico && 'cat-heroi-entra')}>
            <div className="min-w-0">
              <p className="mb-3 font-bold" style={{ color: acento }}>Em destaque · {atual.bloco}</p>
              <h1 className="text-balance text-[clamp(2.4rem,6.5vw,5.2rem)] font-extrabold" style={{ lineHeight: 1.04 }}>{atual.item.titulo}</h1>
              <p className="mt-4 max-w-[46ch] text-lg text-neutral-200">{atual.item.subtitulo}. {c.subtitulo || 'Kits prontos para a sua igreja.'}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button type="button" className={botao} style={{ background: c.cor, color: c.corTexto, boxShadow: `0 10px 34px -10px ${c.cor}` }} onClick={() => setAberto(atual)}>Ver o kit</button>
                {zap && <a href={zap} className={cn(botao, 'border border-white/25 bg-white/10')}>Pedir para a minha igreja</a>}
              </div>
              {destaques.length > 1 && (
                <div className="mt-6 flex" role="group" aria-label="Escolher destaque">
                  {destaques.map((x, i) => <button key={x.item.titulo} type="button" className="h-6 w-9 p-0" aria-label={`Destaque ${i + 1}: ${x.item.titulo}`} aria-current={i === d} onClick={() => setD(i)}><span className="block h-1 rounded-full" style={{ background: i === d ? acento : 'rgba(255,255,255,.3)' }} /></button>)}
                </div>
              )}
            </div>
            <div className="mx-auto hidden w-full max-w-[min(100%,360px)] md:block">
              <div className="relative aspect-[4/5] overflow-hidden rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,.6)]"><Capa item={atual.item} viva={!estatico} /></div>
            </div>
          </div>
        </section>

        <div className="relative z-10 -mt-24">
          <p className="mx-[clamp(16px,4vw,56px)] mb-3 inline-block rounded-full border border-white/20 bg-black/50 px-3 py-1 text-xs text-neutral-200">Protótipo com dados fictícios: nenhum kit abaixo é real nem oficial.</p>
          {blocos.map((b, i) => <Fila key={b.titulo} id={`bloco-${i}`} titulo={b.titulo} itens={b.itens} indice={i} estatico={estatico} onAbrir={(item, bloco) => setAberto({ item, bloco })} />)}
        </div>
      </main>
      <footer className="px-5 py-12 text-center text-sm text-neutral-300">{c.igreja}</footer>

      <dialog ref={dialogo} className="cat-dialogo" aria-labelledby="cat-dt" onClose={() => setAberto(null)} onClick={(e) => { if (e.target === dialogo.current) setAberto(null); }}>
        {aberto && (
          <div>
            <div className="relative aspect-[16/8]"><Capa item={aberto.item} viva={!estatico} /></div>
            <div className="p-6">
              <p className="text-sm font-bold" style={{ color: acento }}>{aberto.bloco}</p>
              <h2 id="cat-dt" className="mt-1 text-2xl font-extrabold" style={{ lineHeight: 1.15 }}>{aberto.item.titulo}</h2>
              <p className="mt-2 text-neutral-300">{aberto.item.subtitulo}. Peças de exemplo: {aberto.item.pecas.join(', ')}.</p>
              <p className="mt-3 text-sm text-neutral-300">Kit fictício, só para mostrar como o catálogo fica.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                {zap && <a href={zap} className={botao} style={{ background: c.cor, color: c.corTexto }}>Pedir no WhatsApp</a>}
                <button type="button" className={cn(botao, 'border border-white/25 bg-white/10')} onClick={() => setAberto(null)}>Fechar</button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
