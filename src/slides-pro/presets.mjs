// Presets do Gerador de Slides PRO: orientam cenas, transições e ritmo sem prender o motor.
// O preset é "a casa" escolhida; os "móveis" (texto, ordem, composição, mídia) continuam nascendo do conteúdo do cliente.

/** Cenas (fundos) que o motor sabe desenhar, no PPTX e na web, com movimento. */
export const CENAS = {
  luz: { escuro: true, desc: 'fundo escuro com luz central (bloom) que respira e título emergindo da luz' },
  foto: { escuro: true, desc: 'foto em tela cheia com movimento lento (Ken Burns) e véu escuro' },
  video: { escuro: true, desc: 'vídeo do cliente em tela cheia, em câmera lenta, sem som, com véu escuro (pessoas, cenário, painel em movimento)' },
  aurora: { escuro: true, desc: 'manchas de luz em tons da marca deslizando devagar, como aurora' },
  bokeh: { escuro: true, desc: 'luzes desfocadas de palco flutuando' },
  raios: { escuro: true, desc: 'feixes de luz diagonais balançando devagar, como refletores' },
  papel: { escuro: false, desc: 'fundo claro limpo com brilho suave na cor da marca' },
  nevoa: { escuro: false, desc: 'fundo claro com névoa colorida se movendo' },
};
export const TRANSICOES = ['fade', 'morph', 'zoom', 'empurrar', 'cortina', 'dissolver'];
export const COMPOSICOES_CAPA = ['centro', 'esquerda', 'baixo'];

export const PRESETS = {
  cinematico: {
    nome: 'Luz cinematográfica',
    desc: 'Sanduíche escuro/claro: capas com foto ou luz que respira, conteúdo claro com pílulas e cartões flutuando, transições suaves.',
    escuras: ['luz', 'foto', 'video', 'aurora'], claras: ['papel', 'nevoa'], escuro: 0.3,
    transicoes: ['fade', 'fade', 'dissolver', 'zoom'], capa: ['centro', 'esquerda', 'baixo'],
    tipos: ['chips', 'cartoes', 'fluxo', 'duo', 'painel', 'destaque'],
  },
  palco: {
    nome: 'Palco noturno',
    desc: 'Tudo escuro como um palco: luzes desfocadas, refletores e aurora; títulos grandes e transições com zoom.',
    escuras: ['bokeh', 'raios', 'aurora', 'video', 'foto', 'luz'], claras: [], escuro: 1,
    transicoes: ['zoom', 'dissolver', 'fade'], capa: ['centro', 'baixo'],
    tipos: ['destaque', 'numero', 'chips', 'linha', 'cartoes', 'painel'],
  },
  editorial: {
    nome: 'Editorial claro',
    desc: 'Revista: muito branco, fotos em meia tela e mosaicos, linha do tempo, transições que empurram e revelam.',
    escuras: ['foto', 'video'], claras: ['papel', 'nevoa'], escuro: 0.15,
    transicoes: ['empurrar', 'cortina', 'fade'], capa: ['esquerda', 'baixo'],
    tipos: ['split', 'mosaico', 'linha', 'duo', 'cartoes', 'destaque'],
  },
  documentario: {
    nome: 'Documentário',
    desc: 'Mídia em primeiro plano: vídeos em câmera lenta e fotos em tela cheia, legendas na parte de baixo, dissolve entre cenas.',
    escuras: ['video', 'foto', 'raios', 'luz'], claras: ['papel'], escuro: 0.65,
    transicoes: ['dissolver', 'fade', 'zoom'], capa: ['baixo', 'esquerda'],
    tipos: ['painel', 'split', 'mosaico', 'destaque', 'linha', 'chips'],
  },
};
PRESETS.surpresa = {
  nome: 'Surpreenda-me',
  desc: 'Mistura livre de todas as habilidades: o motor e a IA escolhem cena, transição e composição de cada slide.',
  escuras: Object.keys(CENAS).filter((c) => CENAS[c].escuro), claras: ['papel', 'nevoa'], escuro: 0.5,
  transicoes: TRANSICOES.filter((t) => t !== 'morph'), capa: COMPOSICOES_CAPA,
  tipos: ['chips', 'cartoes', 'fluxo', 'duo', 'painel', 'split', 'mosaico', 'linha', 'destaque', 'numero'],
};

export const presetDe = (id) => PRESETS[id] || PRESETS.cinematico;

/** Texto das habilidades para a IA (diretora de arte). */
export function habilidadesTxt(presetId) {
  const p = presetDe(presetId);
  return [
    `Preset escolhido: ${p.nome} — ${p.desc}`,
    `Cenas (campo "cena" de cada slide): ${Object.entries(CENAS).map(([k, v]) => `${k} (${v.desc})`).join('; ')}.`,
    `Cenas preferidas neste preset: escuras ${p.escuras.join(', ') || '—'}; claras ${p.claras.join(', ') || 'nenhuma (tudo escuro)'}.`,
    `Transições (campo "transicao"): ${TRANSICOES.join(', ')}. Preferidas: ${[...new Set(p.transicoes)].join(', ')}. "morph" só entre dois slides seguidos que mostram o mesmo celular.`,
    `Tipos que este preset favorece: ${p.tipos.join(', ')}.`,
  ].join('\n');
}
