// Fábrica Adobe — ordem de produção (Fatia F1).
// Junta o pedido (campos já revisados pela equipe + mídias do cliente) com as receitas aprovadas e devolve, por peça,
// os valores de cada espaço do modelo. A ordem é DADO: a fábrica a grava como JSON e o script do After Effects/Photoshop
// só lê valores (nunca executa texto do cliente). Faltas viram pendências visíveis, nunca invenção.
import { createHash } from 'node:crypto';

const LIMPA = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/g;
const texto = (v) => String(v ?? '').replace(LIMPA, ' ').replace(/[ \t]+/g, ' ').trim();
const HEX = /^#[0-9a-f]{6}$/i;

/** Corta no limite sem partir palavra (se der) e marca o corte como pendência. */
function caber(v, max) {
  if (v.length <= max) return { valor: v, cortado: false };
  const parte = v.slice(0, max + 1);
  const i = parte.lastIndexOf(' ');
  return { valor: (i > max * 0.6 ? parte.slice(0, i) : v.slice(0, max)).trim(), cortado: true };
}

/** Lista de palavras (para modelos "uma palavra por cena"): aceita texto separado por vírgula, ponto e vírgula, barra ou linha. */
export function listaPalavras(v) {
  if (Array.isArray(v)) return v.map(texto).filter(Boolean);
  return texto(String(v ?? '').replace(/\r?\n/g, ',')).split(/[,;/|]+/).map((s) => s.trim()).filter(Boolean);
}

function midias(anexos = []) {
  const ok = anexos.filter((a) => a && a.varredura !== 'infectado');
  const ehLogo = (a) => /logo|marca|logotipo/i.test(String(a.nome || ''));
  const img = (a) => /^image\//.test(a.tipo || '');
  const vid = (a) => /^video\//.test(a.tipo || '');
  const aud = (a) => /^audio\//.test(a.tipo || '');
  return {
    logo: ok.filter((a) => img(a) && ehLogo(a)),
    foto: ok.filter((a) => img(a) && !ehLogo(a)),
    video: ok.filter(vid),
    trilha: ok.filter(aud),
  };
}

/** Cores do pedido: primária etc. em #rrggbb. Sem cor válida, o modelo fica com a cor dele (pendência leve). */
function cores(c = {}) {
  const o = {};
  for (const k of ['primaria', 'secundaria', 'destaque', 'fundo', 'texto']) if (HEX.test(String(c[k] || ''))) o[k] = String(c[k]).toLowerCase();
  return o;
}

export function escolherReceita(receitas, peca, receitaId) {
  const aprovadas = receitas.filter((r) => r.status !== 'rascunho' || receitaId);
  if (receitaId) return receitas.find((r) => r.id === receitaId && r.peca === peca) || null;
  return aprovadas.find((r) => r.peca === peca && r.status === 'aprovada') || aprovadas.find((r) => r.peca === peca) || null;
}

/** Preenche uma receita com o pedido. Devolve { valores, pendencias }. */
export function preencher(receita, pedido) {
  const campos = pedido.campos || {};
  const m = midias(pedido.anexos);
  const cor = cores(pedido.cores);
  const palavras = listaPalavras(campos.palavras);
  const valores = [], pendencias = [];
  for (const s of receita.slots) {
    if (s.tipo === 'texto') {
      let v = s.campo === 'palavras' ? (palavras[s.indice ?? 0] || '') : texto(campos[s.campo]);
      if (!v) { if (s.obrigatorio) pendencias.push({ slot: s.id, nivel: 'bloqueia', motivo: `falta "${s.campo}"` }); continue; }
      if (s.maiusculas) v = v.toLocaleUpperCase('pt-BR');
      const f = caber(v, s.max);
      if (f.cortado) pendencias.push({ slot: s.id, nivel: 'aviso', motivo: `texto cortado em ${s.max} caracteres` });
      valores.push({ slot: s.id, tipo: 'texto', camada: s.camada, valor: f.valor });
    } else if (s.tipo === 'cor') {
      const v = cor[s.papel];
      if (!v) { pendencias.push({ slot: s.id, nivel: 'aviso', motivo: `sem cor "${s.papel}": fica a do modelo` }); continue; }
      valores.push({ slot: s.id, tipo: 'cor', camada: s.camada, efeito: s.efeito, valor: v });
    } else {
      const lista = m[s.campo] || [];
      // Fotos e vídeos: sem quantidade suficiente, repete em ciclo (o modelo nunca fica com espaço vazio).
      const a = lista.length ? lista[(s.indice ?? 0) % lista.length] : null;
      if (!a) { if (s.obrigatorio) pendencias.push({ slot: s.id, nivel: 'bloqueia', motivo: `falta ${s.campo}` }); continue; }
      if (lista.length && (s.indice ?? 0) >= lista.length) pendencias.push({ slot: s.id, nivel: 'aviso', motivo: `${s.campo} repetido (poucos arquivos)` });
      valores.push({ slot: s.id, tipo: s.tipo, camada: s.camada, arquivo: { id: a.id, nome: a.nome, tipo: a.tipo, sha256: a.sha256 || null } });
    }
  }
  return { valores, pendencias };
}

/**
 * Monta a ordem de produção.
 * pedido: { projetoId, titulo, campos, cores, anexos: [{id,nome,tipo,sha256,varredura}], pecas: ['vinheta', ...], receitas?: {peca: receitaId} }
 */
export function montarOrdem(pedido, receitas, agora = Date.now()) {
  if (!pedido || !Array.isArray(pedido.pecas) || !pedido.pecas.length) throw Object.assign(new Error('Escolha ao menos uma peça.'), { status: 400 });
  const itens = [];
  for (const peca of [...new Set(pedido.pecas)]) {
    const r = escolherReceita(receitas, peca, pedido.receitas?.[peca]);
    if (!r) { itens.push({ peca, receita: null, valores: [], pendencias: [{ slot: '-', nivel: 'bloqueia', motivo: `nenhuma receita para "${peca}"` }] }); continue; }
    const { valores, pendencias } = preencher(r, pedido);
    itens.push({ peca, receita: { id: r.id, app: r.app, arquivo: r.arquivo, composicao: r.composicao, saida: r.saida, status: r.status }, valores, pendencias });
  }
  const bloqueada = itens.some((i) => i.pendencias.some((p) => p.nivel === 'bloqueia'));
  const corpo = { projetoId: pedido.projetoId ?? null, titulo: texto(pedido.titulo).slice(0, 160), itens };
  const hash = createHash('sha256').update(JSON.stringify(corpo)).digest('hex');
  return { versao: 1, id: `ord-${hash.slice(0, 16)}`, hash, criadaEm: new Date(agora).toISOString(), status: bloqueada ? 'pendente' : 'pronta', ...corpo };
}
