// Disposição e letra das artes de rede social (feed, story, WhatsApp). Determinístico: o modelo de referência orienta
// o PRINCÍPIO (família de letra, caixa, tipo de composição); sem modelo, a semente varia a disposição a cada versão.

export const LAYOUTS = ['classico', 'faixa', 'editorial', 'moldura'];
export const NOMES_LAYOUT = { classico: 'Foto cheia', faixa: 'Faixa de texto', editorial: 'Editorial', moldura: 'Moldura', vazada: 'Foto vazada' };
// Foto vazada (pessoas recortadas, em relevo): só por pedido e com recorte disponível; não entra no sorteio automático.
export const LAYOUTS_PEDIDO = [...LAYOUTS, 'vazada'];
export const pedeFotoVazada = (texto = '') => /foto vazada|vazad[oa]|recortad[oa]|flutuan|em relevo/i.test(String(texto));
export const PECAS_COM_LAYOUT = ['feed', 'story', 'whatsapp'];

// `fator` compensa a largura de cada família na medição do texto (a conferência de geometria é a segunda rede).
export const FONTES = {
  inter: { familia: "'Inter', Arial, sans-serif", fator: 1.06, peso: 800 },
  playfair: { familia: "'Playfair Display', Georgia, serif", fator: 1.1, peso: 700 },
  lora: { familia: "'Lora', Georgia, serif", fator: 1.12, peso: 600 },
  montserrat: { familia: "'Montserrat', Arial, sans-serif", fator: 1.2, peso: 800 },
  poppins: { familia: "'Poppins', Arial, sans-serif", fator: 1.2, peso: 700 },
};
const FONTE_DO_LAYOUT = { classico: 'inter', faixa: 'montserrat', editorial: 'playfair', moldura: 'poppins', vazada: 'playfair' };

function fonteDoModelo(titulo) {
  const t = String(titulo || '').toLowerCase();
  if (!t) return null;
  const semSerifa = /sans[- ]?serif|sem serifa|grotesc|helvetica|arial|inter\b/.test(t);
  if (/montserrat|condensad|display pesad/.test(t)) return 'montserrat';
  if (/poppins|geom[eé]tric|arredondad/.test(t)) return 'poppins';
  if (/lora/.test(t)) return 'lora';
  if (!semSerifa && /serif|serifad|times|georgia|playfair|didone/.test(t)) return 'playfair';
  return semSerifa ? 'inter' : null;
}

function layoutDoModelo(perfil) {
  const t = [perfil?.composicao?.estrutura, perfil?.composicao?.grade, perfil?.identidade?.estilo].join(' ').toLowerCase();
  if (!t.trim()) return null;
  if (/moldura|enquadr|cart[ãa]o|\bcard\b|janela|polaroid/.test(t)) return 'moldura';
  if (/faixa|tarja|bloco s[óo]lido|dividid|metade inferior|split/.test(t)) return 'faixa';
  if (/editorial|coluna|espa[çc]o negativo|minimal|tipogr[áa]fic/.test(t)) return 'editorial';
  return null;
}

/** Devolve { layout, fonte, caixaAlta, peso, origem } para o kit inteiro (mesma família em todas as peças). */
export function escolherEstilo({ perfil = null, semente = 0, preferencia = 'auto' } = {}) {
  const pedido = LAYOUTS_PEDIDO.includes(preferencia) ? preferencia : null;
  const doModelo = layoutDoModelo(perfil);
  const layout = pedido || doModelo || LAYOUTS[Math.abs(Math.trunc(semente)) % LAYOUTS.length];
  const titulo = perfil?.tipografia?.titulo;
  const fonteRef = fonteDoModelo(titulo);
  const fonte = fonteRef || FONTE_DO_LAYOUT[layout];
  const t = String(titulo || '').toLowerCase();
  const caixaAlta = /caixa[- ]?alta|mai[úu]sculas|uppercase/.test(t) && !/caixa mista/.test(t);
  const peso = fonteRef && /\bregular\b|\bleve\b|\blight\b/.test(t) ? 500 : FONTES[fonte].peso;
  return { layout, fonte, caixaAlta, peso, origem: pedido ? 'pedido' : doModelo || fonteRef ? 'modelo' : 'automático' };
}
