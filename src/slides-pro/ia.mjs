// Porta única de IA do Studio Visual Pro: texto, imagem e áudio.
// 1º o hub MCP de IAs (Assessor Studio / CEO), que cruza Gemini, GPT, Claude e outras;
// depois, como reserva, as chaves diretas do servidor. Chaves só em variáveis de ambiente, nunca no código.
// Briefing e anexos são dados não confiáveis: vão sempre marcados como material do cliente.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const has = (v) => Boolean(v && String(v).trim());
const TIMEOUT = (env) => Number(env.SLIDES_PRO_TIMEOUT_MS || 120000);

// ---------- cliente MCP (Streamable HTTP, JSON-RPC 2.0) ----------
export function mcpConfigurado(env = process.env) { return has(env.SVP_IA_MCP_URL); }

async function lerResposta(r) {
  const tipo = r.headers.get('content-type') || '';
  const corpo = await r.text();
  if (!tipo.includes('event-stream')) return JSON.parse(corpo || '{}');
  // SSE: pega a última mensagem JSON-RPC com result/error
  const msgs = corpo.split(/\n\n/).map((b) => b.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')).filter(Boolean);
  for (const m of msgs.reverse()) { try { const j = JSON.parse(m); if (j.result || j.error) return j; } catch { /* ignora */ } }
  throw new Error('MCP: resposta sem resultado');
}

export function clienteMcp({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  let sessao = null, seq = 0;
  const headers = () => ({
    'content-type': 'application/json', accept: 'application/json, text/event-stream',
    ...(has(env.SVP_IA_MCP_TOKEN) ? { authorization: `Bearer ${env.SVP_IA_MCP_TOKEN}` } : {}),
    ...(sessao ? { 'mcp-session-id': sessao } : {}),
  });
  async function rpc(method, params, notificacao = false) {
    const r = await fetchImpl(env.SVP_IA_MCP_URL, {
      method: 'POST', headers: headers(), signal: AbortSignal.timeout(TIMEOUT(env)),
      body: JSON.stringify(notificacao ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++seq, method, params }),
    });
    if (!r.ok && r.status !== 202) throw new Error(`MCP falhou (HTTP ${r.status})`);
    sessao = r.headers.get('mcp-session-id') || sessao;
    if (notificacao) return null;
    const j = await lerResposta(r);
    if (j.error) throw new Error(`MCP: ${j.error.message || 'erro'}`);
    return j.result;
  }
  let pronto = null;
  const iniciar = () => (pronto ||= rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'studio-visual-pro', version: '0.2' } })
    .then(() => rpc('notifications/initialized', {}, true)));
  return {
    async listarFerramentas() { await iniciar(); return (await rpc('tools/list', {}))?.tools || []; },
    async chamar(ferramenta, args) {
      await iniciar();
      const res = await rpc('tools/call', { name: ferramenta, arguments: args });
      if (res?.isError) throw new Error(`MCP ${ferramenta}: ${(res.content || []).map((c) => c.text || '').join(' ').slice(0, 200)}`);
      return res?.content || [];
    },
  };
}
const textoDe = (conteudo) => conteudo.filter((c) => c.type === 'text').map((c) => c.text).join('');

// ---------- orçamento e consumo (por geração) ----------
// Teto de tokens por geração (SVP_ORCAMENTO_TOKENS, padrão 200 mil). Custo em US$ só se o preço estiver configurado
// no servidor (SVP_PRECO_<PROVEDOR>_IN / _OUT, US$ por 1 milhão de tokens): preço muda, então não fica no código.
export const estimarTokens = (t) => Math.ceil(String(t || '').length / 3); // português tokeniza pior que inglês: margem conservadora
export class OrcamentoEsgotado extends Error {}
export class PrecoAusente extends Error {} // não é "orçamento esgotado": o roteador tenta o próximo provedor
// Razão acumulado (JSONL): sobrevive a reinícios e soma todas as gerações. Ativo com SVP_ORCAMENTO_TOTAL_USD.
// Cada chamada paga grava uma RESERVA antes de sair (teto da saída incluído) e uma LIQUIDAÇÃO depois ('real') ou
// uma 'liberada' (erro 4xx: a API recusou, nada foi cobrado). Reserva sem liquidação (queda do processo, timeout,
// 5xx) continua contada como gasto: falha ambígua é tratada como cobrada. Razão ilegível = chamadas pagas bloqueadas.
export function lerRazao(caminho) {
  let texto;
  try { texto = fs.readFileSync(caminho, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return 0; throw e; }
  const porId = new Map();
  let n = 0;
  for (const l of texto.split('\n')) {
    if (!l.trim()) continue;
    const o = JSON.parse(l);
    porId.set(o.id || `legado-${n++}`, o.tipo === 'liberada' ? 0 : Number(o.custoUSD) || 0);
  }
  let g = 0;
  for (const v of porId.values()) g += v;
  return g;
}
export function criarMedidor(env = process.env) {
  const teto = Math.max(0, Number(env.SVP_ORCAMENTO_TOKENS || 200000));
  const tetoUSD = Number(env.SVP_ORCAMENTO_USD || 0);
  const totalUSD = Number(env.SVP_ORCAMENTO_TOTAL_USD || 0);
  const razaoPath = totalUSD > 0 ? path.resolve(env.SVP_LEDGER_PATH || 'data/orcamento-ia.jsonl') : null;
  const acumulado = () => { try { return lerRazao(razaoPath); } catch { throw new OrcamentoEsgotado(`razão de gastos ilegível (${razaoPath}); chamadas pagas bloqueadas por segurança`); } };
  const gravar = (o) => {
    if (!razaoPath) return;
    fs.mkdirSync(path.dirname(razaoPath), { recursive: true });
    fs.appendFileSync(razaoPath, JSON.stringify({ ts: new Date().toISOString(), ...o }) + '\n', { mode: 0o600 });
  };
  const SAIDA_RESERVA = 8000; // = max_tokens das chamadas de texto: teto real da saída de uma chamada
  const preco = (prov) => {
    const P = String(prov).toUpperCase(), pin = Number(env[`SVP_PRECO_${P}_IN`]), pout = Number(env[`SVP_PRECO_${P}_OUT`]);
    return env[`SVP_PRECO_${P}_IN`] && env[`SVP_PRECO_${P}_OUT`] && Number.isFinite(pin) && Number.isFinite(pout) && pin >= 0 && pout >= 0 ? { in: pin, out: pout } : null;
  };
  const chamadas = [];
  const pend = new Map(); // bilhete -> reserva em voo desta geração (chamadas simultâneas enxergam umas às outras)
  const total = () => chamadas.reduce((a, c) => a + c.entrada + c.saida, 0);
  const pendTok = () => [...pend.values()].reduce((a, r) => a + r.previsto + r.saidaMax, 0); // em voo: entrada + saída possível
  const pendUSD = () => [...pend.values()].reduce((a, r) => a + r.usd, 0);
  const gasto = () => chamadas.reduce((a, c) => { if (c.usd != null) return a + c.usd; const p = preco(c.provedor); return a + (p ? (c.entrada * p.in + c.saida * p.out) / 1e6 : 0); }, 0);
  return {
    teto,
    tetoUSD: tetoUSD > 0 ? tetoUSD : null,
    total,
    /** Reserva ANTES da chamada e devolve um bilhete (passe-o a registrar/falhar/liberar).
     *  Lança OrcamentoEsgotado se (gasto + reservas em voo + esta chamada, com a saída no teto) passa de qualquer limite:
     *  tokens da geração, US$ da geração ou US$ TOTAL acumulado. Com teto em US$, provedor sem preço é recusado. */
    reservar(previsto, etapa, provedor, { saidaMax = SAIDA_RESERVA } = {}) {
      if (total() + pendTok() + previsto + saidaMax > teto) throw new OrcamentoEsgotado(`orçamento de tokens da geração esgotado (${total() + pendTok()} de ${teto}) na etapa ${etapa || '?'}`);
      let usd = 0;
      if (tetoUSD > 0 || totalUSD > 0) {
        const p = provedor && preco(provedor);
        if (!p) throw new PrecoAusente(`teto em US$ ativo e preço de ${provedor || '?'} não configurado (SVP_PRECO_${String(provedor || 'X').toUpperCase()}_IN/_OUT)`);
        usd = (previsto * p.in + saidaMax * p.out) / 1e6;
        if (tetoUSD > 0 && gasto() + pendUSD() + usd > tetoUSD) throw new OrcamentoEsgotado(`orçamento de tokens da geração esgotado em US$ (gasto ${gasto().toFixed(4)} + em voo ${pendUSD().toFixed(4)} + previsto ${usd.toFixed(4)} > teto ${tetoUSD}) na etapa ${etapa || '?'}`);
        if (totalUSD > 0) { const ac = acumulado(); if (ac + usd > totalUSD) throw new OrcamentoEsgotado(`orçamento TOTAL em US$ esgotado (acumulado ${ac.toFixed(4)} + previsto ${usd.toFixed(4)} > ${totalUSD}) na etapa ${etapa || '?'}`); }
      }
      const bilhete = `${process.pid}-${randomUUID()}`;
      pend.set(bilhete, { previsto, usd, provedor, etapa, saidaMax });
      gravar({ tipo: 'reserva', id: bilhete, provedor, etapa, entrada: previsto, saida: saidaMax, custoUSD: usd });
      return bilhete;
    },
    registrar({ provedor, etapa = 'geral', entrada = 0, saida = 0, estimado = false, imagens = 0, bilhete = null }) {
      if (bilhete) pend.delete(bilhete);
      chamadas.push({ provedor, etapa, entrada, saida, estimado, imagens });
      const p = preco(provedor);
      gravar({ tipo: 'real', id: bilhete || `${process.pid}-${randomUUID()}`, provedor, etapa, entrada, saida, imagens, estimado, custoUSD: p ? (entrada * p.in + saida * p.out) / 1e6 : null });
    },
    /** Imagem paga: reserva o preço por imagem ANTES da chamada. Com teto em US$ ativo, provedor sem preço é recusado (PrecoAusente). */
    reservarImagem(usd, etapa, provedor) {
      if ((tetoUSD > 0 || totalUSD > 0) && usd == null) throw new PrecoAusente(`teto em US$ ativo e preço por imagem de ${provedor} não configurado (SVP_PRECO_IMAGEM_${String(provedor).toUpperCase().replace(/-/g, '_')})`);
      const v = usd || 0;
      if (tetoUSD > 0 && gasto() + pendUSD() + v > tetoUSD) throw new OrcamentoEsgotado(`orçamento da geração esgotado em US$ antes da imagem (${provedor}) na etapa ${etapa || '?'}`);
      if (totalUSD > 0 && v > 0) { const ac = acumulado(); if (ac + v > totalUSD) throw new OrcamentoEsgotado(`orçamento TOTAL em US$ esgotado antes da imagem (${provedor})`); }
      const bilhete = `${process.pid}-${randomUUID()}`;
      pend.set(bilhete, { previsto: 0, usd: v, provedor, etapa, saidaMax: 0, imagem: true, conhecido: usd != null });
      gravar({ tipo: 'reserva', id: bilhete, provedor, etapa, entrada: 0, saida: 0, imagens: 1, custoUSD: v });
      return bilhete;
    },
    confirmarImagem(bilhete) {
      const r = pend.get(bilhete);
      if (!r) return;
      pend.delete(bilhete);
      chamadas.push({ provedor: r.provedor, etapa: r.etapa, entrada: 0, saida: 0, estimado: false, imagens: 1, usd: r.conhecido ? r.usd : null });
      gravar({ tipo: 'real', id: bilhete, provedor: r.provedor, etapa: r.etapa, entrada: 0, saida: 0, imagens: 1, custoUSD: r.conhecido ? r.usd : null });
    },
    /** Chamada recusada pela API (erro 4xx, exceto 408): nada foi cobrado, a reserva é devolvida. */
    liberar(bilhete) {
      if (!pend.delete(bilhete)) return;
      gravar({ tipo: 'liberada', id: bilhete });
    },
    /** Chamada que falhou: 4xx libera; qualquer outra falha (timeout, queda de rede, 5xx, resposta ilegível) fica COBRADA pelo valor reservado. */
    falhar(bilhete, erro) {
      const r = pend.get(bilhete);
      if (!r) return;
      const st = Number(erro?.status);
      if (st >= 400 && st < 500 && st !== 408) { this.liberar(bilhete); return; }
      pend.delete(bilhete);
      chamadas.push({ provedor: r.provedor, etapa: `${r.etapa}:falha`, entrada: r.previsto, saida: r.saidaMax, estimado: true, imagens: r.imagem ? 1 : 0, ...(r.imagem ? { usd: r.conhecido ? r.usd : null } : {}) });
      gravar({ tipo: 'real', id: bilhete, provedor: r.provedor, etapa: `${r.etapa}:falha`, entrada: r.previsto, saida: r.saidaMax, estimado: true, custoUSD: r.usd });
    },
    resumo() {
      const porEtapa = {};
      let custo = 0, custoConhecido = chamadas.length > 0;
      for (const c of chamadas) {
        const e = (porEtapa[c.etapa] ||= { chamadas: 0, entrada: 0, saida: 0, provedores: [] });
        e.chamadas++; e.entrada += c.entrada; e.saida += c.saida; if (!e.provedores.includes(c.provedor)) e.provedores.push(c.provedor);
        if (c.usd != null) { custo += c.usd; continue; }
        const pin = Number(env[`SVP_PRECO_${String(c.provedor).toUpperCase()}_IN`]), pout = Number(env[`SVP_PRECO_${String(c.provedor).toUpperCase()}_OUT`]);
        if (Number.isFinite(pin) && Number.isFinite(pout) && pin >= 0 && pout >= 0) custo += (c.entrada * pin + c.saida * pout) / 1e6; else custoConhecido = false;
      }
      return {
        chamadas: chamadas.length, tokensEntrada: chamadas.reduce((a, c) => a + c.entrada, 0), tokensSaida: chamadas.reduce((a, c) => a + c.saida, 0),
        teto, tetoUSD: tetoUSD > 0 ? tetoUSD : null, totalUSD: totalUSD > 0 ? totalUSD : null,
        acumuladoUSD: razaoPath ? (() => { try { return Math.round(lerRazao(razaoPath) * 10000) / 10000; } catch { return null; } })() : null,
        estimado: chamadas.some((c) => c.estimado), porEtapa,
        custoUSD: custoConhecido ? Math.round(custo * 10000) / 10000 : null,
        custoObs: custoConhecido ? 'calculado com os preços configurados no servidor' : chamadas.length ? 'configure SVP_PRECO_<PROVEDOR>_IN/_OUT para ver o custo em US$' : 'nenhuma chamada paga',
      };
    },
  };
}

// ---------- texto ----------
export function provedoresTexto(env = process.env) {
  const p = {};
  if (mcpConfigurado(env)) p.ceo = true;
  if (has(env.ANTHROPIC_API_KEY)) p.anthropic = true;
  if (has(env.GEMINI_API_KEY)) p.gemini = true;
  if (has(env.OPENAI_API_KEY)) p.openai = true;
  return p;
}

export function criarClientesTexto({ env = process.env, fetchImpl = globalThis.fetch, medidor = null } = {}) {
  const sinal = () => AbortSignal.timeout(TIMEOUT(env));
  const falha = async (r, nome) => { const e = new Error(`${nome} falhou (HTTP ${r.status}): ${(await r.text().catch(() => '')).slice(0, 200)}`); e.status = r.status; throw e; };
  const mcp = mcpConfigurado(env) ? clienteMcp({ env, fetchImpl }) : null;
  const brutos = {
    // Hub de IAs: a etapa pede o melhor modelo para a tarefa ("refino" ou "roteiro"); o hub escolhe e cruza.
    ...(mcp ? { ceo: async ({ system, user, json, etapa }) => textoDe(await mcp.chamar(env.SVP_IA_MCP_TOOL_TEXTO || 'gerar_texto', { system, prompt: user, json: !!json, etapa: etapa || 'geral', origem: 'studio-visual-pro' })) } : {}),
    anthropic: async ({ system, user }) => {
      const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: sinal(),
        headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: env.SLIDES_PRO_ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 8000, system, messages: [{ role: 'user', content: user }] }),
      });
      if (!r.ok) await falha(r, 'Claude');
      const d = await r.json();
      return { texto: d.content?.find((c) => c.type === 'text')?.text || '', uso: d.usage && { entrada: d.usage.input_tokens || 0, saida: d.usage.output_tokens || 0 } };
    },
    gemini: async ({ system, user, json }) => {
      const model = env.SLIDES_PRO_GEMINI_MODEL || 'gemini-3.8-flash';
      const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: sinal(),
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.8, ...(json ? { responseMimeType: 'application/json' } : {}) },
        }),
      });
      if (!r.ok) await falha(r, 'Gemini');
      const d = await r.json();
      return { texto: d.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '', uso: d.usageMetadata && { entrada: d.usageMetadata.promptTokenCount || 0, saida: d.usageMetadata.candidatesTokenCount || 0 } };
    },
    openai: async ({ system, user, json }) => {
      const r = await fetchImpl('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: sinal(),
        headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: env.SLIDES_PRO_OPENAI_MODEL || 'gpt-4.1-mini',
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      if (!r.ok) await falha(r, 'OpenAI');
      const d = await r.json();
      return { texto: d.choices?.[0]?.message?.content || '', uso: d.usage && { entrada: d.usage.prompt_tokens || 0, saida: d.usage.completion_tokens || 0 } };
    },
  };
  // Cada cliente passa pelo medidor: reserva antes (teto por geração), registra o uso real depois (ou estimado).
  return Object.fromEntries(Object.entries(brutos).map(([nome, fn]) => [nome, async (args) => {
    const previsto = estimarTokens(args.system) + estimarTokens(args.user);
    const bilhete = medidor?.reservar(previsto, args.etapa, nome);
    let r;
    try { r = await fn(args); } catch (e) { medidor?.falhar(bilhete, e); throw e; }
    const texto = typeof r === 'string' ? r : r.texto;
    const uso = typeof r === 'object' && r.uso;
    medidor?.registrar({ provedor: nome, etapa: args.etapa, entrada: uso ? uso.entrada : previsto, saida: uso ? uso.saida : estimarTokens(texto), estimado: !uso, bilhete });
    return texto;
  }]));
}

// ---------- visão (QA visual das peças) ----------
// Mesmas chaves do servidor; regra "qa" decide a ordem. Imagens já reduzidas (JPEG ≤ 768 px) para conter o custo.
export function provedoresVisao(env = process.env) {
  const p = {};
  if (has(env.GEMINI_API_KEY)) p.gemini = true;
  if (has(env.ANTHROPIC_API_KEY)) p.anthropic = true;
  return p;
}
export function criarClientesVisao({ env = process.env, fetchImpl = globalThis.fetch, medidor = null } = {}) {
  const sinal = () => AbortSignal.timeout(TIMEOUT(env));
  const POR_IMAGEM = 1600; // estimativa conservadora de tokens por imagem até 768 px
  const POR_PDF = 9000;    // PDF enviado inteiro (modelo de referência sem pdftoppm): estimativa conservadora para até ~3 páginas de arte
  const medir = async (nome, args, fn) => {
    const previsto = estimarTokens(args.system) + estimarTokens(args.user) + args.imagens.reduce((t, im) => t + (im.mime === 'application/pdf' ? POR_PDF : POR_IMAGEM), 0);
    const bilhete = medidor?.reservar(previsto, args.etapa || 'qa', nome, { saidaMax: 4000 }); // = max_tokens da visão
    let res;
    try { res = await fn(); } catch (e) { medidor?.falhar(bilhete, e); throw e; }
    const { texto, uso } = res;
    medidor?.registrar({ provedor: nome, etapa: args.etapa || 'qa', entrada: uso?.entrada ?? previsto, saida: uso?.saida ?? estimarTokens(texto), estimado: !uso, imagens: args.imagens.length, bilhete });
    return texto;
  };
  const c = {};
  if (has(env.GEMINI_API_KEY)) c.gemini = (args) => medir('gemini', args, async () => {
    const model = env.SVP_QA_GEMINI_MODEL || env.SLIDES_PRO_GEMINI_MODEL || 'gemini-3.8-flash';
    const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: sinal(), headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: args.system }] },
        contents: [{ role: 'user', parts: [{ text: args.user }, ...args.imagens.map((im) => ({ inline_data: { mime_type: im.mime, data: im.base64 } }))] }],
        generationConfig: { temperature: 0.2, responseMimeType: 'application/json' },
      }),
    });
    if (!r.ok) throw Object.assign(new Error(`Gemini visão falhou (HTTP ${r.status})`), { status: r.status });
    const d = await r.json();
    return { texto: d.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '', uso: d.usageMetadata && { entrada: d.usageMetadata.promptTokenCount || 0, saida: d.usageMetadata.candidatesTokenCount || 0 } };
  });
  if (has(env.ANTHROPIC_API_KEY)) c.anthropic = (args) => medir('anthropic', args, async () => {
    const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: sinal(),
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.SVP_QA_ANTHROPIC_MODEL || env.SLIDES_PRO_ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 4000, system: args.system,
        messages: [{ role: 'user', content: [...args.imagens.map((im) => ({ type: im.mime === 'application/pdf' ? 'document' : 'image', source: { type: 'base64', media_type: im.mime, data: im.base64 } })), { type: 'text', text: args.user }] }],
      }),
    });
    if (!r.ok) throw Object.assign(new Error(`Claude visão falhou (HTTP ${r.status})`), { status: r.status });
    const d = await r.json();
    return { texto: d.content?.find((x) => x.type === 'text')?.text || '', uso: d.usage && { entrada: d.usage.input_tokens || 0, saida: d.usage.output_tokens || 0 } };
  });
  return c;
}

// ---------- imagens (fundos cinematográficos) ----------
// Regras do SVP: sem rostos reais, sem logos, sem texto, sem QR Code dentro da imagem gerada.
export const GUARDA_IMAGEM = 'Fotografia cinematográfica realista, sem texto, sem letras, sem logotipos, sem marcas, sem QR Code, sem rostos identificáveis (pessoas de costas, em silhueta ou desfocadas). Luz suave, profundidade de campo, espaço livre para título. Cena: ';

// O hub só entra em imagem/áudio se a regra da atividade não existir ou citar "ceo" (senão anunciava o que o hub não faz).
function hubAtende(env, atividade) {
  const r = env[`SVP_REGRA_${atividade}`];
  return mcpConfigurado(env) && (!has(r) || /\bceo\b/i.test(String(r)));
}

export function limiteImagens(env = process.env) {
  if (has(env.SLIDES_PRO_IMAGENS_MAX)) return Math.max(0, Math.min(8, Number(env.SLIDES_PRO_IMAGENS_MAX) || 0));
  return hubAtende(env, 'IMAGEM') ? 4 : 0; // pelo hub (plano já contratado) liga por padrão; chave direta paga só com teto explícito
}
/**
 * Ordem das IAs de imagem (fonte única: a REGRA "imagem" do time lê daqui).
 * gemini = Nano Banana (Gemini Flash Image, rápido e barato); nano-banana-pro = Gemini 3 Pro Image (mais fiel, mais caro);
 * gpt-image = OpenAI GPT Image. Troca por SVP_REGRA_IMAGEM (ex.: "nano-banana-pro,gpt-image,gemini").
 */
export const ORDEM_IMAGEM = ['ceo', 'gemini', 'nano-banana-pro', 'gpt-image'];
export const ORDEM_IMAGEM_PRO = ['ceo', 'nano-banana-pro', 'gpt-image', 'gemini'];
const APELIDO_IMAGEM = { openai: 'gpt-image', 'gpt': 'gpt-image', 'nano-banana': 'gemini', 'gemini-pro': 'nano-banana-pro', 'nanobananapro': 'nano-banana-pro' };
export const MODELO_IMAGEM = {
  gemini: (env) => env.SLIDES_PRO_IMAGEN_MODEL || 'gemini-3.1-flash-image',
  'nano-banana-pro': (env) => env.SVP_NANO_BANANA_PRO_MODEL || 'gemini-3-pro-image',
  'gpt-image': (env) => env.SLIDES_PRO_OPENAI_IMAGE_MODEL || 'gpt-image-2',
};
function imagemDisponivel(nome, env) {
  if (nome === 'ceo') return hubAtende(env, 'IMAGEM');
  if (nome === 'gemini') return has(env.GEMINI_API_KEY);
  if (nome === 'nano-banana-pro') return has(env.GEMINI_API_KEY) && env.SVP_NANO_BANANA_PRO !== '0';
  if (nome === 'gpt-image') return has(env.OPENAI_API_KEY) && env.SVP_GPT_IMAGE !== '0';
  return false;
}
/** IAs de imagem disponíveis, na ordem da regra. `qualidade: 'pro'` põe Nano Banana Pro e GPT Image na frente. */
export function provedoresImagem(env = process.env, { qualidade } = {}) {
  const regra = has(env.SVP_REGRA_IMAGEM) ? String(env.SVP_REGRA_IMAGEM).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) : null;
  const base = regra || (qualidade === 'pro' ? ORDEM_IMAGEM_PRO : ORDEM_IMAGEM);
  return [...new Set(base.map((n) => APELIDO_IMAGEM[n] || n))].filter((n) => imagemDisponivel(n, env));
}
/** Preço por imagem em US$ (SVP_PRECO_IMAGEM_<PROVEDOR>, ex.: SVP_PRECO_IMAGEM_NANO_BANANA_PRO=0.134). */
export function precoImagem(nome, env = process.env) {
  const v = env[`SVP_PRECO_IMAGEM_${String(nome).toUpperCase().replace(/-/g, '_')}`];
  const n = Number(v);
  return has(v) && Number.isFinite(n) && n >= 0 ? n : null;
}
const TAMANHO_GPT = { '16:9': '1536x1024', '3:2': '1536x1024', '4:3': '1536x1024', '1:1': '1024x1024', '9:16': '1024x1536', '4:5': '1024x1536', '3:4': '1024x1536', '2:3': '1024x1536' };

async function geminiImagem(model, prompt, proporcao, env, fetchImpl, nome) {
  if (model.startsWith('imagen')) { // Imagen usa predict; modelos Gemini (Nano Banana) usam generateContent
    const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:predict`, {
      method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: proporcao, personGeneration: 'dont_allow' } }),
    });
    if (!r.ok) throw Object.assign(new Error(`${nome} imagem HTTP ${r.status}`), { status: r.status });
    const b = (await r.json()).predictions?.[0]?.bytesBase64Encoded;
    if (b) return { bytes: Buffer.from(b, 'base64'), mime: 'image/png' };
    throw new Error(`${nome} sem imagem`);
  }
  const g = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: proporcao } } }),
  });
  if (!g.ok) throw Object.assign(new Error(`${nome} imagem HTTP ${g.status}`), { status: g.status });
  const im = (await g.json()).candidates?.[0]?.content?.parts?.find((x) => x.inlineData?.data)?.inlineData;
  if (im) return { bytes: Buffer.from(im.data, 'base64'), mime: im.mimeType || 'image/png' };
  throw new Error(`${nome} sem imagem`);
}

/**
 * Gera uma imagem (padrão 16:9). Devolve { bytes: Buffer, mime, provedor, modelo, custoUSD }.
 * Com `medidor`, cada imagem passa pelo orçamento: com teto em US$, provedor sem preço por imagem é pulado.
 */
export async function gerarImagem(cena, { env = process.env, fetchImpl = globalThis.fetch, proporcao = '16:9', qualidade, medidor = null, etapa = 'imagem' } = {}) {
  const prompt = GUARDA_IMAGEM + String(cena).slice(0, 400);
  const erros = [];
  for (const prov of provedoresImagem(env, { qualidade })) {
    let bilhete = null;
    try {
      if (prov === 'ceo') {
        const c = await clienteMcp({ env, fetchImpl }).chamar(env.SVP_IA_MCP_TOOL_IMAGEM || 'gerar_imagem', { prompt, proporcao, origem: 'studio-visual-pro' });
        const im = c.find((x) => x.type === 'image');
        if (im?.data) return { bytes: Buffer.from(im.data, 'base64'), mime: im.mimeType || 'image/png', provedor: 'ceo', modelo: 'hub', custoUSD: null };
        throw new Error('hub não devolveu imagem');
      }
      const usd = precoImagem(prov, env);
      if (medidor?.reservarImagem) bilhete = medidor.reservarImagem(usd, etapa, prov);
      const modelo = MODELO_IMAGEM[prov](env);
      let out;
      if (prov === 'gpt-image') {
        const r = await fetchImpl('https://api.openai.com/v1/images/generations', {
          method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
          headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: modelo, prompt, size: TAMANHO_GPT[proporcao] || '1536x1024', n: 1 }),
        });
        if (!r.ok) throw Object.assign(new Error(`GPT Image HTTP ${r.status}`), { status: r.status });
        const b = (await r.json()).data?.[0]?.b64_json;
        if (!b) throw new Error('GPT Image sem imagem');
        out = { bytes: Buffer.from(b, 'base64'), mime: 'image/png' };
      } else {
        out = await geminiImagem(modelo, prompt, proporcao, env, fetchImpl, prov === 'gemini' ? 'Nano Banana' : 'Nano Banana Pro');
      }
      if (bilhete) medidor.confirmarImagem(bilhete);
      return { ...out, provedor: prov, modelo, custoUSD: usd };
    } catch (e) {
      if (bilhete) medidor.falhar(bilhete, e);
      if (e instanceof OrcamentoEsgotado) throw e;
      erros.push(`${prov}: ${String(e.message || e).slice(0, 160)}`);
    }
  }
  throw new Error(erros.join(' | ') || 'nenhum provedor de imagem configurado');
}

// ---------- áudio → texto ----------
export function provedoresAudio(env = process.env) {
  const p = [];
  if (hubAtende(env, 'AUDIO')) p.push('ceo');
  if (has(env.GEMINI_API_KEY)) p.push('gemini');
  if (has(env.OPENAI_API_KEY)) p.push('openai');
  return p;
}

const PEDIDO_TRANSCRICAO = 'Transcreva este áudio em português do Brasil, fiel ao que foi dito, com pontuação. Não resuma, não invente. Só o texto.';

/** Transcreve um áudio (Buffer). Devolve { texto, provedor }. */
export async function transcreverAudio(bytes, mime = 'audio/mpeg', { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const erros = [];
  for (const prov of provedoresAudio(env)) {
    try {
      if (prov === 'ceo') {
        const c = await clienteMcp({ env, fetchImpl }).chamar(env.SVP_IA_MCP_TOOL_AUDIO || 'transcrever_audio', { audio_base64: bytes.toString('base64'), mime, idioma: 'pt-BR', origem: 'studio-visual-pro' });
        const t = textoDe(c).trim();
        if (t) return { texto: t, provedor: 'ceo' };
        throw new Error('hub sem texto');
      }
      if (prov === 'gemini') {
        if (bytes.length > 18 * 1024 * 1024) throw new Error('áudio acima de 18 MB para envio direto');
        const model = env.SLIDES_PRO_GEMINI_MODEL || 'gemini-3.8-flash';
        const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
          headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: PEDIDO_TRANSCRICAO }, { inline_data: { mime_type: mime, data: bytes.toString('base64') } }] }] }),
        });
        if (!r.ok) throw new Error(`Gemini áudio HTTP ${r.status}`);
        const t = (await r.json()).candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
        if (t) return { texto: t, provedor: 'gemini' };
        throw new Error('Gemini sem texto');
      }
      if (prov === 'openai') {
        const fd = new FormData();
        fd.append('model', env.SLIDES_PRO_OPENAI_STT_MODEL || 'gpt-4o-mini-transcribe');
        fd.append('language', 'pt');
        fd.append('file', new Blob([bytes], { type: mime }), 'audio.' + (mime.split('/')[1] || 'mp3').replace(/[^a-z0-9]/g, ''));
        const r = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)), headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: fd });
        if (!r.ok) throw new Error(`OpenAI áudio HTTP ${r.status}`);
        const t = ((await r.json()).text || '').trim();
        if (t) return { texto: t, provedor: 'openai' };
        throw new Error('OpenAI sem texto');
      }
    } catch (e) { erros.push(`${prov}: ${String(e.message || e).slice(0, 160)}`); }
  }
  throw new Error(erros.join(' | ') || 'nenhum provedor de áudio configurado');
}
