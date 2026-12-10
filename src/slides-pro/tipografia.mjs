// Letra e margens do modelo de referência aplicadas ao PPTX. O PowerPoint não embute fontes: só usamos famílias
// que existem em Windows e Mac (lista fechada) e medimos o texto com um fator por família para não estourar a caixa.
// Princípio, não cópia: a família do modelo orienta a escolha; o conteúdo do modelo nunca é lido aqui.

export const FAMILIAS = {
  arial: { face: 'Arial', fator: 1 },
  georgia: { face: 'Georgia', fator: 1.1 },
  times: { face: 'Times New Roman', fator: 0.97 },
  verdana: { face: 'Verdana', fator: 1.18 },
  trebuchet: { face: 'Trebuchet MS', fator: 1.03 },
  tahoma: { face: 'Tahoma', fator: 1.02 },
  calibri: { face: 'Calibri', fator: 0.93 },
};

function familiaDe(texto) {
  const t = String(texto || '').toLowerCase();
  if (!t.trim()) return null;
  for (const [k, re] of [['georgia', /georgia/], ['times', /times/], ['verdana', /verdana/], ['trebuchet', /trebuchet/], ['tahoma', /tahoma/], ['calibri', /calibri/], ['arial', /arial|helvetica/]]) if (re.test(t)) return k;
  const semSerifa = /sans[- ]?serif|sem serifa|grotesc|geom[eé]tric|arredondad|inter\b|montserrat|poppins|roboto|open sans/.test(t);
  if (semSerifa) return 'arial';
  if (/serif|serifad|playfair|lora|garamond|didone|baskerville|merriweather|cambria/.test(t)) return 'georgia';
  return null;
}

/** { titulo:{face,fator}|null, corpo:{face,fator}|null, caixaAlta, regular, margem (polegadas)|null, origem } */
export function tipografiaDoModelo(perfil, { larguraSlide = 13.333 } = {}) {
  if (!perfil) return null;
  const t = perfil.tipografia || {};
  const kt = familiaDe(t.titulo), kc = familiaDe(t.corpo) || (kt === 'georgia' ? 'arial' : kt);
  const tl = String(t.titulo || '').toLowerCase();
  const caixaAlta = /caixa[- ]?alta|mai[úu]sculas|uppercase/.test(tl) && !/caixa mista/.test(tl);
  const regular = /\bregular\b|\bleve\b|\blight\b|\bfin[ao]\b/.test(tl);
  const m = /lateral\D{0,12}(\d+(?:[.,]\d+)?)\s*%/i.exec(String(perfil.espacamentos?.margens || '')) || /(\d+(?:[.,]\d+)?)\s*%/.exec(String(perfil.espacamentos?.margens || ''));
  const pct = m ? Number(String(m[1]).replace(',', '.')) : null;
  const margem = pct != null && pct > 0 && pct <= 20 ? Math.min(1.6, (pct / 100) * larguraSlide) : null;
  if (!kt && !kc && !caixaAlta && !regular && margem == null) return null;
  return {
    titulo: kt ? FAMILIAS[kt] : null, corpo: kc ? FAMILIAS[kc] : null, caixaAlta, regular, margem,
    origem: [kt && `título ${FAMILIAS[kt].face}`, kc && `corpo ${FAMILIAS[kc].face}`, caixaAlta && 'caixa alta', regular && 'peso leve', margem != null && `margem lateral mín. ${margem.toFixed(2)} pol`].filter(Boolean).join(', '),
  };
}
