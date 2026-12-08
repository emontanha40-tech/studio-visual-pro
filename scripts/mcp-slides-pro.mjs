#!/usr/bin/env node
// Servidor MCP (stdio, JSON-RPC 2.0) do Gerador de Slides PRO.
// Qualquer IA com suporte a MCP (Claude Desktop/Code, Gemini CLI, Codex, OpenCode…) usa o MESMO motor e as MESMAS regras do SVP.
// A IA chamadora pode mandar o roteiro pronto (sem gastar chave do servidor) ou deixar o SVP refinar com as IAs dele.
// Uso: node scripts/mcp-slides-pro.mjs   (configuração em docs/SLIDES-PRO-MCP.md)
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const envPath = new URL('../.env', import.meta.url);
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') { try { process.loadEnvFile(envPath); } catch { /* opcional */ } }

const { gerarApresentacao } = await import('../src/slides-pro/index.mjs');
const { salvarAnexo } = await import('../src/slides-pro/media.mjs');
const { carregarRegras } = await import('../src/slides-pro/planner.mjs');
const { PRESETS, habilidadesTxt } = await import('../src/slides-pro/presets.mjs');

const VERSAO = '0.2.0';
const PROTOCOLO = '2025-06-18';
// Pastas de onde a IA pode anexar arquivos locais (separadas por vírgula). Padrão: nenhuma além de uploads do SVP.
const PASTAS = String(process.env.SLIDES_PRO_MCP_PASTAS || '').split(',').map((p) => p.trim()).filter(Boolean).map((p) => path.resolve(p));

const TOOLS = [
  {
    name: 'regras_slides_pro',
    description: 'Retorna as regras completas do Gerador de Slides PRO do Studio Visual Pro (método, linguagem, visual, movimento, tipos de slide e esquema do roteiro). Leia antes de montar um roteiro.',
    inputSchema: { type: 'object', properties: { preset: { type: 'string', enum: Object.keys(PRESETS) } }, additionalProperties: false },
  },
  {
    name: 'gerar_slides_pro',
    description: 'Gera a apresentação no motor do SVP: PowerPoint (.pptx) com animações nativas e a MESMA apresentação em web animada (.html autocontido), com cenas cinematográficas, vídeos em câmera lenta, iPhone animado, painéis e notas do apresentador. Passe "roteiro" (JSON no esquema das regras) para usar o seu próprio roteiro; sem ele, o SVP refina o conteúdo com as IAs configuradas no servidor. Áudios anexados são transcritos.',
    inputSchema: {
      type: 'object',
      properties: {
        tema: { type: 'string', description: 'Tema da palestra ou projeto.' },
        conteudo: { type: 'string', description: 'Conteúdo bruto (texto, transcrição, resposta de outra IA).' },
        publico: { type: 'string' },
        marca: { type: 'string', description: 'Nome curto da marca/projeto.' },
        boasVindas: { type: 'string', description: 'Linha de boas-vindas na capa, ex.: "JMA Tecnologia ao grupo Apsel Tech".' },
        cor: { type: 'string', description: 'Cor da marca #RRGGBB.' },
        duracaoMin: { type: 'integer', minimum: 5, maximum: 90 },
        arquivos: { type: 'array', items: { type: 'string' }, description: 'Caminhos locais de vídeos, imagens, áudios, PDFs ou textos (somente dentro das pastas liberadas em SLIDES_PRO_MCP_PASTAS).' },
        logo: { type: 'string', description: 'Caminho local da logo (PNG).' },
        roteiro: { type: 'object', description: 'Roteiro pronto no esquema de regras_slides_pro (opcional).' },
        semente: { type: 'integer', description: 'Mesma semente = mesma variação visual.' },
        preset: { type: 'string', enum: Object.keys(PRESETS), description: 'Ponto de partida de estilo (as regras do SVP valem para todos).' },
        direcao: { type: 'string', description: 'Pedido livre de estilo, ex.: "clima de culto à noite".' },
      },
      required: ['tema'],
      additionalProperties: false,
    },
  },
];

function liberado(arquivo) {
  const real = path.resolve(arquivo);
  return PASTAS.some((p) => real === p || real.startsWith(p + path.sep));
}

async function anexar(arquivo, papel = '') {
  if (!liberado(arquivo)) throw new Error(`Arquivo fora das pastas liberadas (SLIDES_PRO_MCP_PASTAS): ${path.basename(arquivo)}`);
  return salvarAnexo(await readFile(arquivo), { nome: path.basename(arquivo), papel });
}

async function chamar(nome, args = {}) {
  if (nome === 'regras_slides_pro') return { content: [{ type: 'text', text: (await carregarRegras()) + '\n\n# Habilidades do motor (cenas, transições, presets)\n' + habilidadesTxt(args.preset) }] };
  if (nome === 'gerar_slides_pro') {
    const anexos = [];
    for (const f of (args.arquivos || []).slice(0, 12)) anexos.push((await anexar(f)).id);
    const logo = args.logo ? (await anexar(args.logo, 'logo')).id : undefined;
    const { roteiro, arquivos, ...briefing } = args;
    const r = await gerarApresentacao({ ...briefing, anexos, logo }, roteiro ? { roteiro } : {});
    const resumo = [
      `PowerPoint: ${r.caminho}`,
      `Web animada: ${r.caminhoWeb}`,
      `${r.slides.length} slides · ${(r.bytes / 1048576).toFixed(1)} MB · semente ${r.semente}`,
      `Roteiro: ${r.provedores.roteiro}${r.provedores.refino ? ` · refino: ${r.provedores.refino}` : ''}`,
      ...(r.avisos.length ? ['Avisos: ' + r.avisos.join(' ')] : []),
      'PowerPoint: F5 para ver animações e vídeos. Web animada: abra o .html em qualquer navegador (setas/espaço avançam, F tela cheia, N notas).',
    ].join('\n');
    return { content: [{ type: 'text', text: resumo }], structuredContent: { ...r } };
  }
  throw Object.assign(new Error(`Ferramenta desconhecida: ${nome}`), { code: -32602 });
}

const responder = (id, result, error) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...(error ? { error } : { result }) }) + '\n');

createInterface({ input: process.stdin }).on('line', async (linha) => {
  if (!linha.trim()) return;
  let msg;
  try { msg = JSON.parse(linha); } catch { responder(null, null, { code: -32700, message: 'JSON inválido' }); return; }
  const { id, method, params } = msg;
  if (id === undefined) return; // notificações (initialized, cancelled…)
  try {
    if (method === 'initialize') {
      responder(id, { protocolVersion: params?.protocolVersion || PROTOCOLO, capabilities: { tools: {} }, serverInfo: { name: 'svp-slides-pro', version: VERSAO } });
    } else if (method === 'tools/list') {
      responder(id, { tools: TOOLS });
    } else if (method === 'tools/call') {
      try {
        responder(id, await chamar(params?.name, params?.arguments));
      } catch (e) {
        if (e.code === -32602) throw e;
        const msgErro = e?.issues ? e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') : String(e?.message || e);
        responder(id, { content: [{ type: 'text', text: `Erro: ${msgErro}` }], isError: true });
      }
    } else if (method === 'ping') {
      responder(id, {});
    } else {
      responder(id, null, { code: -32601, message: `Método não suportado: ${method}` });
    }
  } catch (e) {
    responder(id, null, { code: e.code || -32603, message: String(e.message || e) });
  }
});
