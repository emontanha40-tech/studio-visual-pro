import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { BlurFade } from '@/components/ui/blur-fade';
import { cn } from '@/lib/utils';
import type { Conteudo } from './tipos';

type Item = NonNullable<Conteudo['blocos']>[number]['itens'][number];
type Dest = NonNullable<Conteudo['destaques']>[number];
const estiloCapa = (hue = 220) => ({ ['--h1' as string]: hue, ['--h2' as string]: (hue + 42) % 360 }) as CSSProperties;

function Capa({ item, prioridade = false }: { item: Item; prioridade?: boolean }) {
  return (
    <span className="capa" style={estiloCapa(item.hue)} aria-hidden>
      {item.imagem ? <img className="capa-foto" src={`imagens/${item.imagem}`} alt="" loading={prioridade ? 'eager' : 'lazy'} decoding="async" draggable={false} /> : <span className="capa-forma" />}
      <span className="capa-luz" />
    </span>
  );
}

function Fila({ titulo, itens, onAbrir, estatico, indice, id }: { titulo: string; itens: Item[]; onAbrir: (i: Item) => void; estatico: boolean; indice: number; id: string }) {
  const trilho = useRef<HTMLDivElement>(null);
  const [ativo, setAtivo] = useState(-1);
  const andar = (d: number) => trilho.current?.scrollBy({ left: d * trilho.current.clientWidth * 0.85 });
  // No celular não existe "passar o mouse": a capa mais central ganha o zoom lento sozinha.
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
    <section id={id} aria-labelledby={`${id}-t`} className="cat-fila relative mt-1 scroll-mt-24">
      <h2 id={`${id}-t`} className="px-[clamp(16px,4vw,56px)] text-[clamp(1.1rem,2vw,1.5rem)] font-bold" style={{ lineHeight: 1.2 }}>{titulo}</h2>
      <button type="button" className="cat-seta e" aria-label={`Anteriores em ${titulo}`} onClick={() => andar(-1)}>‹</button>
      <button type="button" className="cat-seta d" aria-label={`Próximos em ${titulo}`} onClick={() => andar(1)}>‹</button>
      <div ref={trilho} className="cat-trilho" role="list">
        {itens.map((it, i) => (
          <div role="listitem" key={it.titulo} className="contents">
            <button type="button" className={cn('cartaz', ativo === i && 'ativa')} onClick={() => onAbrir(it)} aria-label={`${it.titulo}. Abrir`}>
              <Capa item={it} />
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
  const destaques: Dest[] = c.destaques ?? [];
  const [d, setD] = useState(0);
  const dRef = useRef(0);
  const pista = useRef<HTMLDivElement>(null);
  const pausaAte = useRef(0);
  const [aberto, setAberto] = useState<Item | null>(null);
  const dialogo = useRef<HTMLDialogElement>(null);
  const [rolou, setRolou] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const acento = c.corNoEscuro;

  useEffect(() => {
    const f = () => { setRolou(scrollY > 24); setProgresso(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)); };
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);

  const irPara = useCallback((i: number, manual = false) => {
    const el = pista.current; if (!el) return;
    if (manual) pausaAte.current = Date.now() + 15000;
    el.scrollTo({ left: i * el.clientWidth, behavior: estatico ? 'auto' : 'smooth' });
  }, [estatico]);
  // O destaque desliza para o lado sozinho; tocar, arrastrar ou clicar nos tracinhos pausa o giro por 15 s.
  useEffect(() => {
    if (estatico || destaques.length < 2) return;
    const t = setInterval(() => {
      if (Date.now() < pausaAte.current || document.hidden || document.querySelector('dialog[open]')) return;
      irPara((dRef.current + 1) % destaques.length);
    }, 8000);
    return () => clearInterval(t);
  }, [estatico, destaques.length, irPara]);
  const aoRolar = () => {
    const el = pista.current; if (!el) return;
    const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
    if (i !== dRef.current) { dRef.current = i; setD(i); }
  };
  useEffect(() => { const el = dialogo.current; if (!el) return; if (aberto && !el.open) el.showModal(); if (!aberto && el.open) el.close(); }, [aberto]);

  if (!destaques.length && !blocos.length) return null;
  const zap = c.whatsapp ? `https://wa.me/${c.whatsapp}?text=${encodeURIComponent('Olá! Quero saber mais sobre os kits.')}` : '';
  const botao = 'inline-flex min-h-12 items-center justify-center rounded-lg px-7 font-bold transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 active:scale-[.98] focus-visible:outline-3 focus-visible:outline-offset-4';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#0a0b0f] text-[#f5f3ee]" style={{ ['--acento' as string]: acento }}>
      <a href="#vitrine" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:p-3 focus:text-black">Ir para os kits</a>
      <div aria-hidden className="fixed top-0 left-0 z-40 h-[3px] w-full origin-left" style={{ background: acento, transform: `scaleX(${progresso})` }} />
      <header className={cn('fixed inset-x-0 top-0 z-30 flex items-center gap-4 px-[clamp(16px,4vw,56px)] backdrop-blur-[16px] backdrop-saturate-150 transition-[padding,background,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]', rolou ? 'bg-[#0a0b0f]/85 py-2 shadow-lg' : 'bg-[#0a0b0f]/35 py-4')}>
        <strong className="shrink-0 tracking-wide">{c.igreja}</strong>
        <nav aria-label="Seções" className="hidden min-w-0 gap-5 text-sm text-neutral-300 md:flex">
          {blocos.map((b, i) => <a key={b.titulo} href={`#bloco-${i}`} className="rounded px-1 whitespace-nowrap hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2">{b.titulo}</a>)}
        </nav>
        {zap && <a href={zap} className={cn(botao, 'ml-auto min-h-10 px-4 text-sm')} style={{ background: c.cor, color: c.corTexto }}>Falar no WhatsApp</a>}
      </header>

      <main id="vitrine">
        {destaques.length > 0 && (
          <section className="relative" aria-roledescription="carrossel" aria-label="Destaques">
            <div ref={pista} onScroll={aoRolar} onPointerDown={() => { pausaAte.current = Date.now() + 15000; }} onWheel={() => { pausaAte.current = Date.now() + 15000; }}
              className="cat-pista flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {destaques.map((x, i) => (
                <div key={x.titulo} role="group" aria-roledescription="slide" aria-label={`${i + 1} de ${destaques.length}: ${x.titulo}`} className={cn('cat-slide relative isolate w-full shrink-0 snap-start snap-always overflow-hidden', i === d && 'ativo')}>
                  {/* Celular: a arte vertical inteira, nítida, sem cortar; o resto é a mesma arte desfocada. Computador: arte larga em tela cheia. */}
                  {x.fundoVertical && (
                    <div aria-hidden className="absolute inset-0 -z-20 md:hidden">
                      <img alt="" src={`imagens/${x.fundoVertical}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} className={cn('absolute inset-0 h-full w-full object-cover', !x.cobreVertical && 'scale-125 blur-3xl brightness-50')} />
                      {!x.cobreVertical && <img alt="" src={`imagens/${x.fundoVertical}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} className="absolute inset-x-0 top-0 h-auto max-h-[64%] w-full object-contain object-top" />}
                    </div>
                  )}
                  <img aria-hidden alt="" src={`imagens/${x.fundo}`} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" draggable={false} style={{ ['--foco-m' as string]: x.focoMobile ?? '60% 40%', ['--foco-d' as string]: x.lado === 'direita' ? '30% 40%' : '62% 40%' }}
                    className={cn('absolute inset-0 -z-20 h-full w-full object-cover', x.fundoVertical && 'max-md:hidden', '[object-position:var(--foco-m)] md:[object-position:var(--foco-d)]', x.claro && 'brightness-[.62] saturate-[.9]', i === d && !estatico && 'cat-clima-lento')} />
                  <div aria-hidden className={cn('absolute inset-0 -z-10', x.lado === 'direita' ? 'bg-[linear-gradient(0deg,#0a0b0f_2%,rgba(10,11,15,.86)_44%,transparent_68%)] md:bg-[linear-gradient(270deg,rgba(10,11,15,.88)_0%,rgba(10,11,15,.45)_36%,transparent_66%),linear-gradient(0deg,#0a0b0f_1%,transparent_38%),linear-gradient(180deg,rgba(10,11,15,.55),transparent_18%)]' : 'bg-[linear-gradient(0deg,#0a0b0f_2%,rgba(10,11,15,.86)_44%,transparent_68%)] md:bg-[linear-gradient(90deg,rgba(10,11,15,.88)_0%,rgba(10,11,15,.45)_36%,transparent_66%),linear-gradient(0deg,#0a0b0f_1%,transparent_38%),linear-gradient(180deg,rgba(10,11,15,.55),transparent_18%)]')} />
                  <div className={cn('cat-conteudo mx-auto flex min-h-[min(94vh,880px)] w-full max-w-7xl items-end px-[clamp(16px,4vw,56px)] pt-24 pb-36 md:items-center', x.lado === 'direita' && 'md:justify-end')}>
                    <div className="min-w-0 max-w-[min(100%,560px)]">
                      <p className="mb-3 text-sm font-bold tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,.9)]" style={{ color: acento }}>{x.etiqueta}</p>
                      <h1 className={cn('text-balance text-[clamp(2.4rem,6vw,5rem)] font-extrabold drop-shadow-[0_4px_24px_rgba(0,0,0,.6)]', )} style={{ lineHeight: 1.03 }}>{x.titulo}</h1>
                      <p className="mt-4 max-w-[46ch] text-[clamp(1rem,1.5vw,1.2rem)] leading-relaxed text-neutral-100 drop-shadow-[0_2px_12px_rgba(0,0,0,.7)]">{x.descricao}</p>
                      <div className="mt-7 flex flex-wrap gap-3">
                        <button type="button" className={botao} style={{ background: c.cor, color: c.corTexto, boxShadow: `0 10px 34px -10px ${c.cor}` }} onClick={() => setAberto({ titulo: x.titulo, imagem: x.capa })}>Ver o kit</button>
                        {zap && <a href={zap} className={cn(botao, 'border border-white/25 bg-white/10')}>Pedir para a minha igreja</a>}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {destaques.length > 1 && (
              <>
                <div className="absolute bottom-[104px] left-0 z-10 flex w-full justify-start px-[clamp(16px,4vw,56px)]" role="group" aria-label="Escolher destaque">
                  {destaques.map((x, i) => <button key={x.titulo} type="button" className="h-8 w-10 p-0" aria-label={`Destaque ${i + 1}: ${x.titulo}`} aria-current={i === d} onClick={() => irPara(i, true)}><span className="block h-1 rounded-full transition-colors duration-500" style={{ background: i === d ? acento : 'rgba(255,255,255,.35)' }} /></button>)}
                </div>
                <button type="button" className="cat-heroi-seta e" aria-label="Destaque anterior" onClick={() => irPara((d + destaques.length - 1) % destaques.length, true)}>‹</button>
                <button type="button" className="cat-heroi-seta d" aria-label="Próximo destaque" onClick={() => irPara((d + 1) % destaques.length, true)}>‹</button>
              </>
            )}
          </section>
        )}

        <div className="relative z-10 -mt-20">
          {blocos.map((b, i) => <Fila key={b.titulo} id={`bloco-${i}`} titulo={b.titulo} itens={b.itens} indice={i} estatico={estatico} onAbrir={setAberto} />)}
        </div>
      </main>
      <footer className="px-5 py-12 text-center text-sm text-neutral-300">{c.igreja}</footer>

      <dialog ref={dialogo} className="cat-dialogo" aria-labelledby="cat-dt" onClose={() => setAberto(null)} onClick={(e) => { if (e.target === dialogo.current) setAberto(null); }}>
        {aberto && (
          <div className="grid gap-5 p-6 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center">
            <div className="relative aspect-[4/5] overflow-hidden rounded-xl"><Capa item={aberto} prioridade /></div>
            <div>
              <h2 id="cat-dt" className="text-2xl font-extrabold" style={{ lineHeight: 1.15 }}>{aberto.titulo}</h2>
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
