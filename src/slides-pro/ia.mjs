// Porta única de IA do Studio Visual Pro: texto, imagem e áudio.
// 1º o hub MCP de IAs (Assessor Studio / CEO), que cruza Gemini, GPT, Claude e outras;
// depois, como reserva, as chaves diretas do servidor. Chaves só em variáveis de ambiente, nunca no código.
// Briefing e anexos são dados não confiáveis: vão sempre marcados como material do cliente.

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

// ---------- texto ----------
export function provedoresTexto(env = process.env) {
  const p = {};
  if (mcpConfigurado(env)) p.ceo = true;
  if (has(env.ANTHROPIC_API_KEY)) p.anthropic = true;
  if (has(env.GEMINI_API_KEY)) p.gemini = true;
  if (has(env.OPENAI_API_KEY)) p.openai = true;
  return p;
}

export function criarClientesTexto({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const sinal = () => AbortSignal.timeout(TIMEOUT(env));
  const falha = async (r, nome) => { throw new Error(`${nome} falhou (HTTP ${r.status}): ${(await r.text().catch(() => '')).slice(0, 200)}`); };
  const mcp = mcpConfigurado(env) ? clienteMcp({ env, fetchImpl }) : null;
  return {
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
      return d.content?.find((c) => c.type === 'text')?.text || '';
    },
    gemini: async ({ system, user, json }) => {
      const model = env.SLIDES_PRO_GEMINI_MODEL || 'gemini-2.5-flash';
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
      return d.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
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
      return (await r.json()).choices?.[0]?.message?.content || '';
    },
  };
}

// ---------- imagens (fundos cinematográficos) ----------
// Regras do SVP: sem rostos reais, sem logos, sem texto, sem QR Code dentro da imagem gerada.
export const GUARDA_IMAGEM = 'Fotografia cinematográfica realista, sem texto, sem letras, sem logotipos, sem marcas, sem QR Code, sem rostos identificáveis (pessoas de costas, em silhueta ou desfocadas). Luz suave, profundidade de campo, espaço livre para título. Cena: ';

export function limiteImagens(env = process.env) {
  if (has(env.SLIDES_PRO_IMAGENS_MAX)) return Math.max(0, Math.min(8, Number(env.SLIDES_PRO_IMAGENS_MAX) || 0));
  return mcpConfigurado(env) ? 4 : 0; // pelo hub (plano já contratado) liga por padrão; chave direta paga só com teto explícito
}
export function provedoresImagem(env = process.env) {
  const p = [];
  if (mcpConfigurado(env)) p.push('ceo');
  if (has(env.GEMINI_API_KEY)) p.push('gemini');
  if (has(env.OPENAI_API_KEY)) p.push('openai');
  return p;
}

/** Gera uma imagem 16:9. Devolve { bytes: Buffer, mime, provedor }. */
export async function gerarImagem(cena, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const prompt = GUARDA_IMAGEM + String(cena).slice(0, 400);
  const erros = [];
  for (const prov of provedoresImagem(env)) {
    try {
      if (prov === 'ceo') {
        const c = await clienteMcp({ env, fetchImpl }).chamar(env.SVP_IA_MCP_TOOL_IMAGEM || 'gerar_imagem', { prompt, proporcao: '16:9', origem: 'studio-visual-pro' });
        const im = c.find((x) => x.type === 'image');
        if (im?.data) return { bytes: Buffer.from(im.data, 'base64'), mime: im.mimeType || 'image/png', provedor: 'ceo' };
        throw new Error('hub não devolveu imagem');
      }
      if (prov === 'gemini') {
        const model = env.SLIDES_PRO_IMAGEN_MODEL || 'imagen-4.0-generate-001';
        const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:predict`, {
          method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
          headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({ instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: '16:9', personGeneration: 'dont_allow' } }),
        });
        if (!r.ok) throw new Error(`Gemini imagem HTTP ${r.status}`);
        const b = (await r.json()).predictions?.[0]?.bytesBase64Encoded;
        if (b) return { bytes: Buffer.from(b, 'base64'), mime: 'image/png', provedor: 'gemini' };
        throw new Error('Gemini sem imagem');
      }
      if (prov === 'openai') {
        const r = await fetchImpl('https://api.openai.com/v1/images/generations', {
          method: 'POST', signal: AbortSignal.timeout(TIMEOUT(env)),
          headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: env.SLIDES_PRO_OPENAI_IMAGE_MODEL || 'gpt-image-1', prompt, size: '1536x1024', n: 1 }),
        });
        if (!r.ok) throw new Error(`OpenAI imagem HTTP ${r.status}`);
        const b = (await r.json()).data?.[0]?.b64_json;
        if (b) return { bytes: Buffer.from(b, 'base64'), mime: 'image/png', provedor: 'openai' };
        throw new Error('OpenAI sem imagem');
      }
    } catch (e) { erros.push(`${prov}: ${String(e.message || e).slice(0, 160)}`); }
  }
  throw new Error(erros.join(' | ') || 'nenhum provedor de imagem configurado');
}

// ---------- áudio → texto ----------
export function provedoresAudio(env = process.env) {
  const p = [];
  if (mcpConfigurado(env)) p.push('ceo');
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
        const model = env.SLIDES_PRO_GEMINI_MODEL || 'gemini-2.5-flash';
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
