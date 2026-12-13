import http from 'node:http';
import { opcoesIASD } from './src/clientes/iasd.mjs';
import { temLogoOficial, lerLogoOficial, guardarLogoOficial, guardarLogoDepartamento } from './src/cerebro/logo-oficial.mjs';
import { existsSync, createReadStream } from 'node:fs';
import { pipeline } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { carregarAcervo } from './src/acervo-catalogo.mjs';
import { extractSemanticBriefing, BRAND_KITS } from './src/website/brandKit.mjs';
import { KIT_PIECES, PRESETS, CATEGORIES } from './src/kit/catalog.mjs';
import { buildIdentity } from './src/kit/identity.mjs';
import { buildKit } from './src/kit/batch.mjs';
import { createTeaserQueue } from './src/kit/teaser.mjs';
import { openKitHistoryStore, isBatchId, createBatchSlug, publishKitSite } from './src/kit/historyStore.mjs';
import { fillQuickBrief } from './src/brand/quickBrief.mjs';
import { generateKit } from './src/brand/kitService.mjs';
import { openProjectStore, isKitId } from './src/brand/projectStore.mjs';
import { lerBriefing } from './src/clientes/leitura.mjs';
import { lerSegredo, abrirClientes } from './src/clientes/store.mjs';
import { openStyleStore, isPresetId } from './src/style-lab/store.mjs';
import { extractStyleFromUrl } from './src/style-lab/urlExtractor.mjs';
import { extractStyleFromImage } from './src/style-lab/imageExtractor.mjs';
import { extractStyleFromVideo } from './src/style-lab/videoExtractor.mjs';
import { generateCampaignPiece, publishedFile, PUBLISHED_DIR } from './src/brand/campaignService.mjs';
import { pathToFileURL } from 'node:url';
import { readFile, readdir } from 'node:fs/promises';
import { CampaignQueue } from './src/queues/campaignQueue.ts';
import { createMediaProvider } from './src/services/ai-media/index.ts';
import { gerarApresentacao, caminhoLote } from './src/slides-pro/index.mjs';
import { statusTime, conversarCeo } from './src/time/time.mjs';
import { salvarAnexo, carregarAnexo, MAX_UPLOAD_BYTES, SLIDES_DIR } from './src/slides-pro/media.mjs';
import * as cerebro from './src/cerebro/cerebro.mjs';
import * as campanhas from './src/campanhas/campanhas.mjs';
import * as agenda from './src/campanhas/agenda.mjs';
import { guardarBase, miniDe, arquivoDe, packBase, retirarBase, MAX_BASE } from './src/campanhas/base.mjs';
import { inspecionar, pecasParaParecer, lerParecer, PROMPT_FISCAL } from './src/campanhas/fiscal.mjs';
import { campanhaPorId } from './src/campanhas/catalogo.mjs';
import { chamar } from './src/slides-pro/planner.mjs';
import { ordemDaRegra } from './src/time/time.mjs';
import { descobrirPadrao } from './src/cerebro/detetive.mjs';
import { provedoresDisponiveis, criarClientes } from './src/slides-pro/planner.mjs';
import { provedoresImagem, provedoresAudio, limiteImagens, criarMedidor, provedoresVisao, criarClientesVisao } from './src/slides-pro/ia.mjs';
import { analisarModelo } from './src/slides-pro/referencia.mjs';
import { lerProducao, resumoProducao, decidir, refinar, entrega, caminhoVersao } from './src/slides-pro/producao.mjs';
import { PRESETS as SLIDES_PRESETS } from './src/slides-pro/presets.mjs';
import { PECAS_KIT as SLIDES_PECAS_KIT } from './src/slides-pro/schema.mjs';
import { especificacao as especificacaoKit } from './src/slides-pro/kit.mjs';

const execFileAsync = promisify(execFile);

// Carrega .env automaticamente (Node 22+) para que FAL_KEY / ANTHROPIC_API_KEY nunca fiquem vazias
const envPath = new URL('.env', import.meta.url);
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // ignora erro de leitura de .env opcional
  }
}

const port = Number(process.env.PORT || 4173);
const bindHost = process.env.BIND_HOST || '127.0.0.1';
const rawExtraHosts = (process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);
const MAX_BODY_BYTES = 64 * 1024;

function normalizeAllowedHosts(hosts, serverPort) {
  return hosts
    .map((h) => String(h).trim())
    .filter(Boolean)
    .flatMap((h) => (h.includes(':') ? [h] : [h, `${h}:${serverPort}`]));
}

const routes = new Map([
  ['/', ['public/slides-pro.html', 'text/html']],
  ['/classico', ['public/index.html', 'text/html']],
  ['/website', ['public/website.html', 'text/html']],
  ['/showcase', ['public/showcase.html', 'text/html']],
  ['/estilo', ['public/estilo.html', 'text/html']],
  ['/app.mjs', ['public/app.mjs', 'text/javascript']],
  ['/website.mjs', ['public/website.mjs', 'text/javascript']],
  ['/kit', ['public/kit.html', 'text/html']],
  ['/shell.mjs', ['public/shell.mjs', 'text/javascript']],
  ['/kit.mjs', ['public/kit.mjs', 'text/javascript']],
  ['/estilo.mjs', ['public/estilo.mjs', 'text/javascript']],
  ['/showcase.mjs', ['public/showcase.mjs', 'text/javascript']],
  ['/style.css', ['public/style.css', 'text/css']],
  ['/engine.mjs', ['src/engine.mjs', 'text/javascript']],
  ['/acervo.mjs', ['public/acervo.mjs', 'text/javascript']],
  ['/slides-pro', ['public/slides-pro.html', 'text/html']],
  ['/slides-pro.mjs', ['public/slides-pro.mjs', 'text/javascript']],
  ['/time', ['public/time.html', 'text/html']],
  ['/revisao', ['public/revisao.html', 'text/html']],
  ['/clientes', ['public/clientes.html', 'text/html']],
  ['/clientes.mjs', ['public/clientes.mjs', 'text/javascript']],
  // Prévia interna da página do cliente (mesmos arquivos do portal público).
  ['/previa-briefing', ['portal/b.html', 'text/html']],
  ['/portal.css', ['portal/b.css', 'text/css']],
  ['/portal.mjs', ['portal/b.mjs', 'text/javascript']],
  ['/quem.mjs', ['portal/quem.mjs', 'text/javascript']],
  ['/privacidade', ['portal/privacidade.html', 'text/html']],
  ['/campanhas', ['public/campanhas.html', 'text/html']],
  ['/vitrine', ['public/vitrine.html', 'text/html']],
  ['/vitrine.mjs', ['public/vitrine.mjs', 'text/javascript']],
  ['/campanhas.mjs', ['public/campanhas.mjs', 'text/javascript']],
  ['/cerebro', ['public/cerebro.html', 'text/html']],
  ['/cerebro.mjs', ['public/cerebro.mjs', 'text/javascript']],
  ['/icones.mjs', ['public/icones.mjs', 'text/javascript']],
  ['/revisao.mjs', ['public/revisao.mjs', 'text/javascript']],
  ['/time.mjs', ['public/time.mjs', 'text/javascript']],
  ['/ceo-chat.mjs', ['public/ceo-chat.mjs', 'text/javascript']],
]);

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error(`Corpo da requisição excede o limite de ${Math.round(maxBytes / 1024)} KB.`));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error(`Arquivo excede o limite de ${Math.round(maxBytes / (1024 * 1024))} MB.`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function getDefaultQueue() {
  return new CampaignQueue({ mediaProvider: createMediaProvider() });
}

export function getProvidersStatus(env = process.env) {
  const fal = Boolean(env.FAL_KEY && String(env.FAL_KEY).trim());
  const anthropic = Boolean(env.ANTHROPIC_API_KEY && String(env.ANTHROPIC_API_KEY).trim());
  const gemini = Boolean(env.GEMINI_API_KEY && String(env.GEMINI_API_KEY).trim());
  const artDirectorProvider = gemini ? 'gemini' : anthropic ? 'anthropic' : 'none';
  const readyForGeneration = fal && artDirectorProvider !== 'none';
  return {
    ok: true,
    readyForGeneration,
    artDirectorProvider,
    providers: {
      fal: {
        configured: fal,
        role: 'Geração de imagens e vídeos (Flux, Ideogram, Imagen 3, Upscaler, Kling)',
      },
      anthropic: {
        configured: anthropic,
        role: 'Diretor de Arte (Claude)',
      },
      gemini: {
        configured: gemini,
        role: 'Diretor de Arte e QA Visual multimodal (Gemini Vision)',
      },
    },
  };
}

/** Resumo do fiscal do kit para a tela (cabeçalho ASCII): por peça, status e até 2 motivos de bloqueio. */
export function resumoFiscal(qa) {
  const pecas = Object.entries(qa).map(([id, q]) => ({
    id, status: q.status,
    motivos: (q.issues || []).filter((i) => i.severidade === 'BLOCKER').slice(0, 2).map((i) => String(i.observado).slice(0, 120)),
    avisos: (q.issues || []).filter((i) => i.severidade === 'WARNING').length,
  }));
  let txt = encodeURIComponent(JSON.stringify(pecas));
  while (txt.length > 6000 && pecas.some((p) => p.motivos.length)) { pecas.find((p) => p.motivos.length).motivos.pop(); txt = encodeURIComponent(JSON.stringify(pecas)); }
  return txt;
}

/**
 * @param {{ lerAcervo?: typeof carregarAcervo, campaignQueue?: CampaignQueue | null, extraAllowedHosts?: string[], projectStore?: ReturnType<typeof openProjectStore> | null, styleStore?: ReturnType<typeof openStyleStore> | null, kitHistoryStore?: ReturnType<typeof openKitHistoryStore> | null, kitDeps?: Record<string, any>, env?: NodeJS.ProcessEnv | Record<string, string | undefined> }} [options]
 */
export function createServer({ lerAcervo = carregarAcervo, campaignQueue = null, extraAllowedHosts = rawExtraHosts, projectStore = null, styleStore = null, kitHistoryStore = null, kitDeps = {}, env = process.env } = {}) {
  const teaserQueue = createTeaserQueue(kitDeps.renderTeaser);
  let slidesProOcupado = false; // um lote por vez: vídeo + IA pesam no servidor
  let analisandoModelo = false; // análise de modelo de referência: uma por vez (paga IA)
  let gerandoCampanha = false;
  let ceoOcupado = 0; // no máximo 3 conversas com o CEO ao mesmo tempo
  let activeQueue = campaignQueue ?? null;
  let activeStore = projectStore ?? null;
  let activeStyleStore = styleStore ?? null;
  let activeKitHistoryStore = kitHistoryStore ?? null;
  let clientesStore = null;
  const getClientes = () => clientesStore ?? (clientesStore = abrirClientes(env.SVP_CLIENTES_DB || undefined, { segredo: lerSegredo(env.SVP_LINK_SEGREDO_ARQ || undefined) }));
  const getStore = () => activeStore ?? (activeStore = openProjectStore());
  const getStyleStore = () => activeStyleStore ?? (activeStyleStore = openStyleStore());
  const getKitHistoryStore = () => activeKitHistoryStore ?? (activeKitHistoryStore = openKitHistoryStore());
  const enrichPreset = (payload) => {
    if (!payload || typeof payload !== 'object') return payload;
    delete payload.custom_brand_kit;
    if (payload.identidade && typeof payload.identidade === 'object') delete payload.identidade.custom_brand_kit;
    const modelo = payload.modelo || payload.identidade?.modelo;
    if (typeof modelo === 'string' && modelo.startsWith('custom-')) {
      const preset = getStyleStore().getPreset(modelo);
      if (preset?.brand_kit) {
        if (payload.identidade && typeof payload.identidade === 'object') {
          return { ...payload, identidade: { ...payload.identidade, custom_brand_kit: preset.brand_kit } };
        }
        return { ...payload, custom_brand_kit: preset.brand_kit };
      }
      throw new Error('O preset selecionado não está mais disponível.');
    }
    return payload;
  };
  let extractingStyle = false;
  async function runStyleExtraction(res, work) {
    if (extractingStyle) {
      sendJson(res, 429, { ok: false, erro: 'Uma extração de estilo já está em andamento.' });
      return;
    }
    extractingStyle = true;
    try {
      const result = await work();
      sendJson(res, 200, { ok: true, ...result });
    } catch (err) {
      sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Falha ao extrair o estilo.' });
    } finally {
      extractingStyle = false;
    }
  }
  const publishDir = kitDeps.publishDir ?? PUBLISHED_DIR;
  const normalizedExtraHosts = normalizeAllowedHosts(extraAllowedHosts, port);

  const server = http.createServer(async (req, res) => {
    const addr = server.address();
    const activePort = typeof addr === 'object' && addr ? addr.port : port;
    const allowedHosts = [
      `127.0.0.1:${port}`,
      `localhost:${port}`,
      `127.0.0.1:${activePort}`,
      `localhost:${activePort}`,
      ...normalizedExtraHosts,
    ];
    if (!allowedHosts.includes(req.headers.host)) {
      res.writeHead(403);
      res.end('Host recusado');
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host}`);
    const pathname = urlObj.pathname;
    if (req.method === 'GET' && pathname === '/favicon.ico') { res.writeHead(204, { 'cache-control': 'public, max-age=86400' }); res.end(); return; }

    if (req.method === 'GET' && pathname === '/api/health') {
      const providers = getProvidersStatus(env);
      sendJson(res, 200, {
        ok: true,
        service: 'studio-visual-pro',
        readyForGeneration: providers.readyForGeneration,
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/providers/status') {
      sendJson(res, 200, getProvidersStatus(env));
      return;
    }

    if (req.method === 'POST' && pathname === '/api/campaigns') {
      // Com orçamento total ativo (homologação), esta fila chama IA FORA do medidor: bloqueada até ser medida.
      if (Number(env.SVP_ORCAMENTO_TOTAL_USD) > 0) { sendJson(res, 403, { erro: 'Rota fora do controle de orçamento da homologação (SVP_ORCAMENTO_TOTAL_USD). Use /api/slides-pro/gerar.' }); return; }
      try {
        const brief = await readJsonBody(req);
        const queue = activeQueue ?? (activeQueue = getDefaultQueue());
        const job = queue.enqueue(brief);
        const completed = await queue.runJob(job.id);
        const status = completed.status === 'SHOWCASE_READY' ? 201 : 422;
        sendJson(res, status, completed);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Falha ao iniciar produção.';
        const status = /FAL_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY/.test(message) ? 503 : 400;
        sendJson(res, status, { erro: message });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/brand/generate') {
      try {
        const piece = await generateCampaignPiece(await readJsonBody(req));
        sendJson(res, 201, piece);
      } catch (err) {
        sendJson(res, 400, { erro: err instanceof Error ? err.message : 'Falha ao gerar peça.' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/brand/kit') {
      try {
        const result = await generateKit(await readJsonBody(req), { store: getStore(), ...kitDeps });
        sendJson(res, 201, result);
      } catch (err) {
        sendJson(res, 400, { erro: err instanceof Error ? err.message : 'Falha ao gerar kit.' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/kit/teasers') {
      try {
        const { status, body } = teaserQueue.submit(enrichPreset(await readJsonBody(req)));
        sendJson(res, status, body);
      } catch {
        sendJson(res, 400, { code: 'invalid_briefing', erro: 'Não foi possível ler o briefing.' });
      }
      return;
    }

    const teaserMatch = /^\/api\/kit\/teasers\/([a-f0-9-]{36})(\/video)?$/.exec(pathname);
    if (req.method === 'GET' && teaserMatch) {
      const [, id, isVideo] = teaserMatch;
      const job = teaserQueue.get(id);
      if (!job) {
        sendJson(res, 404, { code: 'teaser_not_found', erro: 'Teaser indisponível. Gere novamente.' });
      } else if (!isVideo) {
        const { status, format, code, erro } = job;
        sendJson(res, 200, { id, status, format, code, erro,
          videoUrl: status === 'ready' ? `/api/kit/teasers/${id}/video` : undefined });
      } else if (job.status !== 'ready') {
        sendJson(res, 409, { code: 'teaser_not_ready', erro: job.erro || 'O vídeo ainda está sendo gerado.' });
      } else {
        const video = job.video;
        const headers = {
          'Content-Type': 'video/mp4',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Accept-Ranges': 'bytes',
        };
        if (urlObj.searchParams.has('download')) {
          headers['Content-Disposition'] = `attachment; filename="teaser-${job.format.replace(':', 'x')}.mp4"`;
        }
        const range = req.headers.range;
        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          const start = match?.[1] ? Number(match[1]) : Math.max(0, video.length - Number(match?.[2]));
          const end = match?.[1] && match[2] ? Math.min(Number(match[2]), video.length - 1) : video.length - 1;
          if (!match || start > end) {
            res.writeHead(416, { 'Content-Range': `bytes */${video.length}` }).end();
            return;
          }
          res.writeHead(206, { ...headers, 'Content-Length': end - start + 1,
            'Content-Range': `bytes ${start}-${end}/${video.length}` }).end(video.subarray(start, end + 1));
        } else {
          res.writeHead(200, { ...headers, 'Content-Length': video.length }).end(video);
        }
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/kit/ai-fill') {
      try {
        const { briefing } = await readJsonBody(req);
        const r = await fillQuickBrief(String(briefing ?? ''));
        const bText = String(briefing ?? '').toLowerCase();
        const modelo = /igreja|culto|minist[eé]r|s[eé]rie b[ií]blica|confer[eê]ncia crist[aã]|pastor/.test(bText)
          ? 'ministerial-serie'
          : /su[ií][çc]o|minimalista|arquitetura|galeria|est[uú]dio de design/.test(bText)
            ? 'minimalista-suico'
            : ({ saas_modern: 'tech-cinematografico', local_authority: 'editorial-clean', product_launch: 'comercial-conversao' }[r.archetype] || 'tech-cinematografico');
        const cut = (t, n) => String(t).slice(0, n);
        sendJson(res, 200, { ok: true, origem: r.source, campos: {
          marca: cut(r.tokens?.brand_name ?? r.brand_name ?? '', 60), nicho: cut(String(briefing).trim(), 80),
          slogan: cut(r.headline, 140), subtitulo: cut(r.subtitle, 200), modelo,
        } });
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Não foi possível preencher a identidade.' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/kit/identity') {
      try {
        sendJson(res, 200, { ok: true, identidade: buildIdentity(enrichPreset(await readJsonBody(req))) });
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Identidade inválida.' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/kit/build') {
      try {
        const rawBody = await readJsonBody(req);
        // Fiscal de qualidade (geometria + arte pronta) ligado por padrão; SVP_KIT_FISCAL=0 desliga.
        const fiscal = 'qa' in kitDeps ? kitDeps.qa : (env.SVP_KIT_FISCAL === '0' ? null : {});
        const { zip, manifest, identity, publishedSite } = await buildKit(enrichPreset(rawBody), { ...(kitDeps.rasterizer && { rasterizer: kitDeps.rasterizer }), ...(kitDeps.renderTeaser && { teaserRenderer: kitDeps.renderTeaser }), ...(kitDeps.photoResolver && { photoResolver: kitDeps.photoResolver }), qa: fiscal });
        const batchId = `lote-${randomUUID().slice(0, 8)}`;
        const slug = createBatchSlug(identity.marca, batchId);
        let liveUrl = null;
        if (publishedSite) {
          const pub = publishKitSite(publishedSite, slug, { baseDir: publishDir });
          liveUrl = pub?.url || null;
        }
        const briefingSrc = rawBody?.identidade && typeof rawBody.identidade === 'object' ? rawBody.identidade : rawBody;
        getKitHistoryStore().saveBatch({
          id: batchId,
          slug,
          marca: identity.marca,
          titulo: identity.headlines?.principal || briefingSrc?.slogan || identity.marca,
          modelo: briefingSrc?.modelo || identity.kit?.id || 'tech-cinematografico',
          liveUrl,
          piecesCount: manifest.pecas.length,
          briefing: {
            marca: briefingSrc?.marca ?? identity.marca,
            nicho: briefingSrc?.nicho ?? identity.nicho,
            slogan: briefingSrc?.slogan ?? identity.headlines?.principal ?? '',
            subtitulo: briefingSrc?.subtitulo ?? identity.headlines?.subtitulo ?? '',
            data: briefingSrc?.data ?? identity.evento?.data ?? '',
            local: briefingSrc?.local ?? identity.evento?.local ?? '',
            modelo: briefingSrc?.modelo ?? identity.kit?.id ?? 'tech-cinematografico',
          },
          pieces: manifest.pecas.map((p) => p.id),
        });
        const headers = {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="kit-studio-visual-pro.zip"',
          'X-Kit-Pecas': String(manifest.pecas.length),
          'X-Kit-Batch-Id': batchId,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        };
        if (liveUrl) headers['X-Kit-Live-Url'] = liveUrl;
        if (manifest.qa) headers['X-Kit-Fiscal'] = resumoFiscal(manifest.qa);
        res.writeHead(200, headers);
        res.end(zip);
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Falha ao gerar kit.' });
      }
      return;
    }

    const delBatchMatch = /^\/api\/kit\/history\/([a-z0-9-]+)$/.exec(pathname);
    if (req.method === 'DELETE' && delBatchMatch) {
      if (req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` &&
            req.headers.origin !== `https://${req.headers.host}`)) {
        sendJson(res, 403, { ok: false, erro: 'Origem não autorizada.' });
        return;
      }
      const id = delBatchMatch[1];
      if (!isBatchId(id) || !getKitHistoryStore().deleteBatch(id)) {
        sendJson(res, 404, { ok: false, erro: 'Campanha não encontrada.' });
        return;
      }
      sendJson(res, 200, { ok: true, id });
      return;
    }

    // ===== Fatia 12: Laboratório de Estilo (Engenharia Reversa de DNA Visual & Motion) =====
    if (pathname.startsWith('/api/style-lab/') && req.method !== 'GET' &&
        (req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin && req.headers.origin !== `http://${req.headers.host}` &&
            req.headers.origin !== `https://${req.headers.host}`))) {
      sendJson(res, 403, { ok: false, erro: 'Origem não autorizada.' });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/style-lab/presets') {
      const nativos = Object.values(BRAND_KITS).map((k) => ({ id: k.id, name: k.nome, source_type: 'native', brand_kit: k }));
      const customizados = getStyleStore().listPresets(100);
      sendJson(res, 200, { ok: true, nativos, customizados });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/style-lab/presets') {
      try {
        const body = await readJsonBody(req, 512 * 1024);
        const saved = getStyleStore().savePreset(body);
        sendJson(res, 201, { ok: true, preset: saved });
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Falha ao salvar preset.' });
      }
      return;
    }

    const delPresetMatch = /^\/api\/style-lab\/presets\/([a-z0-9-]+)$/.exec(pathname);
    if (req.method === 'DELETE' && delPresetMatch) {
      const id = delPresetMatch[1];
      if (!isPresetId(id) || !getStyleStore().deletePreset(id)) {
        sendJson(res, 404, { ok: false, erro: 'Preset não encontrado.' });
        return;
      }
      sendJson(res, 200, { ok: true, id });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/style-lab/extract/url') {
      await runStyleExtraction(res, async () => {
        const body = await readJsonBody(req);
        const extractor = kitDeps.extractStyleFromUrl || extractStyleFromUrl;
        return extractor(body.url, { allowPrivate: Boolean(kitDeps.allowPrivateUrls) });
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/style-lab/extract/image') {
      await runStyleExtraction(res, async () => {
        const body = await readJsonBody(req, 12 * 1024 * 1024);
        const rawB64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
        if (!rawB64) throw new Error('Envie uma imagem em base64 para extração.');
        const buf = Buffer.from(rawB64, 'base64');
        const extractor = kitDeps.extractStyleFromImage || extractStyleFromImage;
        return extractor(buf, {
          mimeType: body.mimeType || 'image/png',
          filename: body.filename || 'referencia.png',
        });
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/style-lab/extract/video') {
      await runStyleExtraction(res, async () => {
        const ct = String(req.headers['content-type'] || '').toLowerCase();
        let buf;
        let filename = urlObj.searchParams.get('filename') || 'referencia.mp4';
        if (ct.includes('application/json')) {
          const body = await readJsonBody(req, 36 * 1024 * 1024);
          const rawB64 = String(body.videoBase64 || '').replace(/^data:[^;]+;base64,/, '');
          buf = Buffer.from(rawB64, 'base64');
          if (body.filename) filename = body.filename;
        } else {
          buf = await readRawBody(req, 26 * 1024 * 1024);
        }
        const extractor = kitDeps.extractStyleFromVideo || extractStyleFromVideo;
        return extractor(buf, { filename });
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/website/extract') {
      try {
        const payload = enrichPreset(await readJsonBody(req));
        const ast = extractSemanticBriefing(payload);
        sendJson(res, 200, { ok: true, ast, brand_kits: Object.keys(BRAND_KITS) });
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Falha na extração semântica.' });
      }
      return;
    }

    if (req.method === 'POST' && pathname === '/api/website/build') {
      try {
        const payload = await readJsonBody(req);
        const safeSlug = String(payload.slug || 'connect-oficial').replace(/[^a-zA-Z0-9_-]/g, '') || 'connect-oficial';
        const outDir = `/home/ubuntu/workspaces/Projetos/site-${safeSlug}`;
        const pyCode = [
          'import json, sys',
          'sys.path.insert(0, "/home/ubuntu/workspaces/Projetos/Assessor-Studio")',
          'from site_builder.engine import SiteBriefing, build_site',
          'data = json.loads(sys.argv[1])',
          'res = build_site(SiteBriefing.from_dict(data), sys.argv[2])',
          'print(json.dumps(res, ensure_ascii=False))',
        ].join('; ');
        const { stdout } = await execFileAsync('python3', ['-c', pyCode, JSON.stringify(payload), outDir]);
        sendJson(res, 200, JSON.parse(stdout.trim()));
      } catch (err) {
        sendJson(res, 400, { ok: false, erro: err instanceof Error ? err.message : 'Falha ao gerar site.' });
      }
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/website/preview/')) {
      const rest = pathname.slice('/api/website/preview/'.length);
      const [rawSlug, ...parts] = rest.split('/');
      const safeSlug = (rawSlug || 'connect-oficial').replace(/[^a-zA-Z0-9_-]/g, '') || 'connect-oficial';
      const relFile = parts.join('/') || 'index.html';
      const baseDir = path.resolve(`/home/ubuntu/workspaces/Projetos/site-${safeSlug}`);
      const target = path.resolve(baseDir, relFile);
      if (!target.startsWith(baseDir) || !existsSync(target)) {
        res.writeHead(404);
        res.end('Não encontrado');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png' }[ext] || 'application/octet-stream';
      const data = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      res.end(data);
      return;
    }

    // ---------- Gerador de Slides PRO (docs/REGRAS-SLIDES-PRO.md) ----------
    if (req.method === 'GET' && pathname === '/api/slides-pro/status') {
      const p = provedoresDisponiveis(env);
      sendJson(res, 200, {
        ok: true, provedores: p, modo: Object.keys(p).length ? 'ia' : 'local',
        imagens: { provedores: provedoresImagem(env), limite: limiteImagens(env) },
        audio: { provedores: provedoresAudio(env) },
        orcamento: (() => { const r = criarMedidor(env).resumo(); return { tetoGeracaoUSD: r.tetoUSD, totalUSD: r.totalUSD, acumuladoUSD: r.acumuladoUSD, tetoTokens: r.teto }; })(),
        presets: Object.entries(SLIDES_PRESETS).map(([id, v]) => ({ id, nome: v.nome, desc: v.desc })),
        kit: SLIDES_PECAS_KIT.map((id) => especificacaoKit(id)),
      });
      return;
    }
    // Interpreta um modelo de referência (engenharia visual). Usa IA com visão com teto de custo; no PPTX há leitura medida sem custo.
    let mRef; if (req.method === 'POST' && (mRef = pathname.match(/^\/api\/slides-pro\/referencia\/([a-f0-9]{24})\/analisar$/))) {
      if (analisandoModelo) { sendJson(res, 429, { erro: 'Já existe uma análise de modelo em andamento. Aguarde.' }); return; }
      analisandoModelo = true;
      try {
        const medidor = criarMedidor(env);
        const r = await analisarModelo(mRef[1], { visao: criarClientesVisao({ env, medidor }), forcar: urlObj.searchParams.get('refazer') === '1' });
        sendJson(res, 200, { ...r, custo: (() => { const x = medidor.resumo(); return { tokensEntrada: x.tokensEntrada, tokensSaida: x.tokensSaida, usd: x.custoUSD, acumuladoUSD: x.acumuladoUSD }; })() });
      } catch (e) {
        sendJson(res, e?.constructor?.name === 'OrcamentoEsgotado' ? 402 : 400, { erro: String(e?.message || e).slice(0, 300) });
      } finally { analisandoModelo = false; }
      return;
    }
    if (req.method === 'POST' && pathname === '/api/slides-pro/anexos') {
      try {
        const buf = await readRawBody(req, MAX_UPLOAD_BYTES);
        const salvar = kitDeps.slidesProSalvar || salvarAnexo;
        const meta = await salvar(buf, {
          nome: urlObj.searchParams.get('nome') || 'anexo',
          mime: String(req.headers['content-type'] || ''),
          papel: ['logo', 'referencia'].includes(urlObj.searchParams.get('papel')) ? urlObj.searchParams.get('papel') : '',
        });
        sendJson(res, 200, { ok: true, anexo: meta });
      } catch (e) {
        sendJson(res, 400, { erro: String(e?.message || e).slice(0, 300) });
      }
      return;
    }
    // Cérebro (INTERNO): memória de estilo e regras da casa, aplicadas sozinhas em toda geração.
    if (pathname === '/api/campanhas' || pathname.startsWith('/api/campanhas/')) {
      try {
        const org = req.headers.origin;
        if (req.method !== 'GET' && org && org !== `http://${req.headers.host}` && org !== `https://${req.headers.host}`) { sendJson(res, 403, { erro: 'Origem não permitida.' }); return; }
        const ctx = { dir: campanhas.dirCampanhas(env), cerebroDir: cerebro.dirCerebro(env) };
        const dados = Object.fromEntries(urlObj.searchParams);
        let m;
        if (pathname === '/api/campanhas' && req.method === 'GET') {
          const agendas = await agenda.lerAgendas({ dir: agenda.dirAgendas(env) });
          const divergencias = agenda.conflitos(agendas);
          sendJson(res, 200, { ok: true, campanhas: (await campanhas.listarCampanhas(ctx)).map((c) => ({ ...c, conflito: divergencias[c.id] || '' })) }); return;
        }
        if (pathname === '/api/campanhas/agenda' && req.method === 'GET') {
          const agendas = await agenda.lerAgendas({ dir: agenda.dirAgendas(env) });
          sendJson(res, 200, { ok: true, agendas: agendas.map((a) => ({ sede: a.sede, ano: a.ano, fonte: a.fonte, eventos: a.eventos.length })), eventos: agenda.cruzar(agendas, urlObj.searchParams.get('sede') || ''), kits: agenda.KIT_POR_TIPO }); return;
        }
        if (pathname === '/api/campanhas/agenda' && req.method === 'POST') { sendJson(res, 201, { ok: true, ...(await agenda.salvarAgenda(await readJsonBody(req, 200 * 1024), { dir: agenda.dirAgendas(env) })) }); return; }
        if (req.method === 'POST' && (m = pathname.match(/^\/api\/campanhas\/logo-departamento\/([a-z-]{2,40})$/))) { await guardarLogoDepartamento(m[1], await readRawBody(req, 6 * 1024 * 1024), { dir: ctx.cerebroDir }); sendJson(res, 201, { ok: true }); return; }
        if (m = pathname.match(/^\/api\/campanhas\/([a-z0-9-]{1,40})\/(base|pack|aprovar|teste|parecer|retirar)(?:\/([a-f0-9]{16})(\/mini)?)?$/)) {
          const [, id, acao, chave, mini] = m;
          if (!campanhas.existe(id)) { sendJson(res, 404, { erro: 'Campanha não encontrada.' }); return; }
          if (acao === 'base' && req.method === 'POST' && !chave) { sendJson(res, 201, { ok: true, item: await guardarBase(id, urlObj.searchParams.get('nome'), await readRawBody(req, MAX_BASE + 1024), { ...ctx, fonte: urlObj.searchParams.get('fonte') || undefined }) }); return; }
          if (acao === 'retirar' && req.method === 'POST' && chave) { await retirarBase(id, chave, urlObj.searchParams.get('motivo'), ctx); sendJson(res, 200, { ok: true }); return; }
          if (acao === 'base' && req.method === 'GET' && chave) {
            const a = mini ? { data: await miniDe(id, chave, ctx), mime: 'image/jpeg' } : await arquivoDe(id, chave, ctx);
            const cabecalho = { 'content-type': a.mime, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', ...(mini ? {} : { 'content-disposition': `inline; filename="${a.item.nome}"` }) };
            // iPhone só toca vídeo se o servidor entregar por trechos.
            const faixa = String(req.headers.range || '').match(/^bytes=(\d+)-(\d*)$/);
            if (faixa && Number(faixa[1]) < a.data.length) {
              const de = Number(faixa[1]), ate = Math.min(faixa[2] ? Number(faixa[2]) : a.data.length - 1, a.data.length - 1);
              res.writeHead(206, { ...cabecalho, 'content-range': `bytes ${de}-${ate}/${a.data.length}`, 'content-length': ate - de + 1 }); res.end(a.data.subarray(de, ate + 1)); return;
            }
            res.writeHead(200, cabecalho); res.end(a.data); return;
          }
          const campos = { local: String(dados.local || '').slice(0, 70), quando: String(dados.quando || '').slice(0, 50) };
          if (acao === 'teste' && req.method === 'GET') { sendJson(res, 200, { ok: true, ...(await inspecionar(id, campos, { ...ctx, campanha: campanhaPorId(id) })) }); return; }
          if (acao === 'parecer' && req.method === 'POST') {
            const medidor = criarMedidor(env), clientes = criarClientesVisao({ env, medidor });
            const pecas = await pecasParaParecer(id, campos, ctx);
            if (!pecas.length || !Object.keys(clientes).length) { sendJson(res, 409, { erro: pecas.length ? 'Nenhuma IA de visão configurada.' : 'Não há peça visual para avaliar.' }); return; }
            const r = await chamar(clientes, ordemDaRegra('qa', Object.fromEntries(Object.keys(clientes).map((k) => [k, true])), env), {
              etapa: 'qa', system: PROMPT_FISCAL, imagens: pecas.map((x) => ({ mime: 'image/jpeg', base64: x.base64 })), user: `Campanha: ${campanhaPorId(id).nome}. Peças, na ordem: ${pecas.map((x) => x.nome).join('; ')}.` }, lerParecer);
            if (!r.provedor) { sendJson(res, 502, { erro: `A IA não respondeu: ${(r.erros || []).join(' | ').slice(0, 200)}` }); return; }
            sendJson(res, 200, { ok: true, ...r.valor, provedor: r.provedor, pecas: pecas.map((x) => x.nome) }); return;
          }
          if (acao === 'pack' && req.method === 'GET') {
            // Trava: o kit definitivo só sai se o fiscal não reprovar nada.
            const laudo = await inspecionar(id, campos, { ...ctx, campanha: campanhaPorId(id) });
            if (laudo.situacao === 'reprovado') { sendJson(res, 409, { erro: 'O fiscal reprovou o kit. Corrija antes de gerar.', ...laudo }); return; }
            const zip = await packBase(id, campos, ctx);
            res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${id}_pack_oficial.zip"`, 'x-content-type-options': 'nosniff' }); res.end(zip); return;
          }
          if (acao === 'aprovar' && req.method === 'POST') { await campanhas.aprovar(id, urlObj.searchParams.get('versao'), ctx); sendJson(res, 200, { ok: true }); return; }
        }
        if (req.method === 'GET' && (m = pathname.match(/^\/api\/campanhas\/([a-z0-9-]{1,40})\/previa\/([a-z]{1,20})\/([a-z]{1,20})$/))) {
          const jpg = await campanhas.peca(m[1], m[2], m[3], dados, ctx);
          res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }); res.end(jpg); return;
        }
        if (req.method === 'GET' && (m = pathname.match(/^\/api\/campanhas\/([a-z0-9-]{1,40})\/kit\/([a-z]{1,20})$/))) {
          const zip = await campanhas.kitZip(m[1], m[2], dados, ctx);
          res.writeHead(200, { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${m[1]}_${m[2]}.zip"`, 'x-content-type-options': 'nosniff' }); res.end(zip); return;
        }
        if (req.method === 'POST' && (m = pathname.match(/^\/api\/campanhas\/([a-z0-9-]{1,40})\/arte$/))) {
          if (gerandoCampanha) { sendJson(res, 429, { erro: 'Já existe uma arte sendo criada. Aguarde.' }); return; }
          gerandoCampanha = true;
          try { sendJson(res, 201, { ok: true, ...(await campanhas.gerarArte(m[1], { ...ctx, env })) }); } finally { gerandoCampanha = false; }
          return;
        }
        if (req.method === 'POST' && (m = pathname.match(/^\/api\/campanhas\/([a-z0-9-]{1,40})\/oficial\/([a-z]{1,10})$/))) {
          await campanhas.guardarOficial(m[1], m[2], await readRawBody(req, 26 * 1024 * 1024), ctx); sendJson(res, 201, { ok: true }); return;
        }
        sendJson(res, 404, { erro: 'Rota não encontrada.' }); return;
      } catch (e) { sendJson(res, e.status || 500, { erro: e.status ? e.message : `Não foi possível concluir: ${String(e.message).slice(0, 160)}` }); return; }
    }
    if (pathname === '/api/iasd' && req.method === 'GET') {
      sendJson(res, 200, { ok: true, ...opcoesIASD(), temLogoOficial: await temLogoOficial({ dir: cerebro.dirCerebro(env) }) }); return;
    }
    if (pathname === '/api/cerebro' || pathname.startsWith('/api/cerebro/')) {
      try {
        const org = req.headers.origin;
        if (req.method !== 'GET' && org && org !== `http://${req.headers.host}` && org !== `https://${req.headers.host}`) { sendJson(res, 403, { erro: 'Origem não permitida.' }); return; }
        const dir = cerebro.dirCerebro(env);
        const escopo = urlObj.searchParams.get('escopo') || 'tudo';
        let m;
        if (pathname === '/api/cerebro/logo' && req.method === 'GET') {
          const png = await lerLogoOficial({ dir });
          if (!png) { sendJson(res, 404, { erro: 'Logo oficial ainda não cadastrada.' }); return; }
          res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(png); return;
        }
        if (pathname === '/api/cerebro/logo' && req.method === 'POST') { await guardarLogoOficial(await readRawBody(req, 6 * 1024 * 1024), { dir }); sendJson(res, 201, { ok: true }); return; }
        if (pathname === '/api/cerebro' && req.method === 'GET') { sendJson(res, 200, { ok: true, itens: await cerebro.listar({ dir }) }); return; }
        if (pathname === '/api/cerebro/texto' && req.method === 'POST') { sendJson(res, 201, { ok: true, item: await cerebro.guardarTexto(await readJsonBody(req, 32 * 1024), { dir }) }); return; }
        if (pathname === '/api/cerebro/dna' && req.method === 'POST') { sendJson(res, 201, { ok: true, ...(await descobrirPadrao({ env, dir })) }); return; }
        if (pathname === '/api/cerebro/referencia' && req.method === 'POST') {
          if (analisandoModelo) { sendJson(res, 429, { erro: 'Já existe uma análise em andamento. Aguarde.' }); return; }
          analisandoModelo = true;
          try {
            const nome = urlObj.searchParams.get('nome') || 'referencia';
            const meta = await salvarAnexo(await readRawBody(req, 40 * 1024 * 1024), { nome, mime: String(req.headers['content-type'] || ''), papel: 'referencia' });
            const r = await analisarModelo(meta.id, { visao: kitDeps.cerebroVisao || criarClientesVisao({ env, medidor: criarMedidor(env) }) });
            const anexo = await carregarAnexo(meta.id);
            const previa = anexo.previas[0] ? await readFile(anexo.previas[0]) : null;
            sendJson(res, 201, { ok: true, item: await cerebro.guardarReferencia({ nome, perfil: r.perfil, previa, escopo }, { dir }), avisos: r.avisos });
          } finally { analisandoModelo = false; }
          return;
        }
        if ((m = pathname.match(/^\/api\/cerebro\/([a-f0-9]{16})\/previa$/)) && req.method === 'GET') {
          const img = await readFile(path.join(dir, `${m[1]}.jpg`)).catch(() => null);
          if (!img) { sendJson(res, 404, { erro: 'Sem miniatura.' }); return; }
          res.writeHead(200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=3600' }); res.end(img); return;
        }
        if ((m = pathname.match(/^\/api\/cerebro\/([a-f0-9]{16})$/)) && req.method === 'DELETE') {
          const achou = await cerebro.remover(m[1], { dir });
          sendJson(res, achou ? 200 : 404, achou ? { ok: true } : { erro: 'Item não encontrado.' }); return;
        }
        sendJson(res, 404, { erro: 'Não encontrado.' });
      } catch (e) {
        sendJson(res, e?.constructor?.name === 'OrcamentoEsgotado' ? 402 : 400, { erro: String(e?.message || e).slice(0, 300) });
      }
      return;
    }
    // Clientes e projetos (INTERNO da Connect; o cliente não acessa o SVP).
    if (pathname === '/api/clientes' || pathname.startsWith('/api/clientes/') || pathname.startsWith('/api/projetos/')) {
      try {
        // Escritas só da própria página (mesma origem): bloqueia formulários de outros sites no navegador de quem está na rede.
        const org = req.headers.origin;
        if (req.method !== 'GET' && org && org !== `http://${req.headers.host}` && org !== `https://${req.headers.host}`) { sendJson(res, 403, { erro: 'Origem não permitida.' }); return; }
        const cl = getClientes();
        let m;
        if (pathname === '/api/clientes' && req.method === 'GET') { sendJson(res, 200, { ok: true, clientes: cl.listarClientes(urlObj.searchParams.get('q') || '') }); return; }
        if (pathname === '/api/clientes' && req.method === 'POST') { sendJson(res, 201, { ok: true, cliente: cl.criarCliente(await readJsonBody(req, 32 * 1024)) }); return; }
        if ((m = pathname.match(/^\/api\/clientes\/(\d{1,9})$/)) && req.method === 'GET') {
          const c = cl.obterCliente(m[1]);
          if (!c) { sendJson(res, 404, { erro: 'Cliente não encontrado.' }); return; }
          sendJson(res, 200, { ok: true, cliente: c }); return;
        }
        if ((m = pathname.match(/^\/api\/clientes\/(\d{1,9})\/projetos$/)) && req.method === 'POST') {
          sendJson(res, 201, { ok: true, projeto: cl.criarProjeto(m[1], (await readJsonBody(req, 8 * 1024)).titulo) }); return;
        }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/status$/)) && req.method === 'POST') {
          sendJson(res, 200, { ok: true, projeto: cl.mudarStatus(m[1], (await readJsonBody(req, 4 * 1024)).status) }); return;
        }
        if (pathname === '/api/projetos/chegaram' && req.method === 'GET') {
          const pedidos = cl.chegaram().map((p) => ({ projetoId: p.projetoId, ...p.origem, tema: p.campos.tema, data: p.campos.data, local: p.campos.local, leitura: lerBriefing(p) }));
          sendJson(res, 200, { ok: true, pedidos }); return;
        }
        // Leva os arquivos do cliente para a criação (o da logo, pelo nome, entra como logo oficial).
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/importar$/)) && req.method === 'POST') {
          const salvar = kitDeps.slidesProSalvar || salvarAnexo;
          const anexos = [], pulados = [];
          let logo = null;
          for (const a of cl.listarAnexos(m[1]).slice(0, 12)) {
            const f = cl.lerAnexo(m[1], a.id);
            if (!f || f.varredura !== 'limpo') { pulados.push(`${a.nome}: sem verificação de antivírus; baixe e confira antes de usar`); continue; }
            const ehLogo = !logo && /logo|marca/i.test(f.nome) && /^image\//.test(f.tipo);
            try {
              const meta = await salvar(await readFile(f.caminho), { nome: f.nome, mime: f.tipo, papel: ehLogo ? 'logo' : '' });
              if (ehLogo) logo = meta.id; else anexos.push(meta);
            } catch (e) { pulados.push(`${a.nome}: ${String(e.message).slice(0, 120)}`); }
          }
          sendJson(res, 200, { ok: true, anexos, logo, pulados }); return;
        }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/link$/)) && req.method === 'GET') {
          const l = cl.linkAtual(m[1]);
          const base = String(env.SVP_PORTAL_URL || `http://127.0.0.1:${env.SVP_PORTAL_PORT || 4195}`).replace(/\/+$/, '');
          sendJson(res, 200, { ok: true, url: l ? `${base}/b/${l.token}` : null, expiraEm: l?.expiraEm ?? null, portalPublico: Boolean(env.SVP_PORTAL_URL) }); return;
        }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/link$/)) && req.method === 'POST') {
          const { dias } = await readJsonBody(req, 1024);
          const l = cl.gerarLink(m[1], { dias });
          const base = String(env.SVP_PORTAL_URL || `http://127.0.0.1:${env.SVP_PORTAL_PORT || 4195}`).replace(/\/+$/, '');
          // O banco guarda só o hash; a equipe pode rever o link (GET). Gerar outro invalida o anterior.
          sendJson(res, 201, { ok: true, url: `${base}/b/${l.token}`, expiraEm: l.expiraEm, portalPublico: Boolean(env.SVP_PORTAL_URL) }); return;
        }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/link\/revogar$/)) && req.method === 'POST') { cl.revogarLink(m[1]); sendJson(res, 200, { ok: true }); return; }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/anexos$/)) && req.method === 'GET') { sendJson(res, 200, { ok: true, anexos: cl.listarAnexos(m[1]) }); return; }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/anexos\/(\d{1,9})$/)) && req.method === 'GET') {
          const a = cl.lerAnexo(m[1], m[2]);
          if (!a) { sendJson(res, 404, { erro: 'Arquivo não encontrado.' }); return; }
          // Sempre como download, com tipo fixo pelo conteúdo validado: nunca renderizado dentro do SVP.
          res.writeHead(200, { 'content-type': a.tipo, 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'no-store' });
          pipeline(createReadStream(a.caminho), res, () => {}); return; // erro de leitura só encerra esta resposta, não derruba o SVP
        }
        // Exclusão (LGPD: "posso pedir a exclusão"): apaga também os arquivos do disco. Irreversível; a tela pede confirmação.
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/excluir$/)) && req.method === 'POST') { cl.excluirProjeto(m[1]); sendJson(res, 200, { ok: true }); return; }
        if ((m = pathname.match(/^\/api\/clientes\/(\d{1,9})\/excluir$/)) && req.method === 'POST') { cl.excluirCliente(m[1]); sendJson(res, 200, { ok: true }); return; }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/prefill$/)) && req.method === 'GET') { sendJson(res, 200, { ok: true, ...cl.prefillDoProjeto(m[1]) }); return; }
        if ((m = pathname.match(/^\/api\/projetos\/(\d{1,9})\/briefings$/)) && req.method === 'GET') { sendJson(res, 200, { ok: true, briefings: cl.briefingsDoProjeto(m[1]) }); return; }
        sendJson(res, 404, { erro: 'Rota não encontrada.' });
      } catch (e) {
        sendJson(res, e?.status || 400, { erro: String(e?.message || e).slice(0, 300) });
      }
      return;
    }
    // Área de Suporte: time de IAs (com a regra de uso), agentes do SVP, hub do Assessor Studio e chat do CEO.
    if (req.method === 'GET' && pathname === '/api/time') {
      sendJson(res, 200, { ok: true, ...(await statusTime({ env, fetchImpl: kitDeps.fetchImpl })) });
      return;
    }
    if (req.method === 'POST' && pathname === '/api/ceo/chat') {
      if (ceoOcupado >= 3) { sendJson(res, 429, { erro: 'O CEO está respondendo outras mensagens. Tente em alguns segundos.' }); return; }
      ceoOcupado++;
      try {
        const body = await readJsonBody(req, 64 * 1024);
        const r = await conversarCeo({ mensagens: Array.isArray(body.mensagens) ? body.mensagens : [], briefing: body.briefing && typeof body.briefing === 'object' ? body.briefing : {} }, { env, fetchImpl: kitDeps.fetchImpl, clientes: kitDeps.ceoClientes });
        sendJson(res, 200, { ok: true, ...r });
      } catch (e) {
        sendJson(res, 400, { erro: String(e?.message || e).slice(0, 300) });
      } finally { ceoOcupado--; }
      return;
    }
    if (req.method === 'POST' && pathname === '/api/slides-pro/gerar') {
      if (slidesProOcupado) { sendJson(res, 429, { erro: 'Já existe uma apresentação sendo gerada. Aguarde alguns segundos.' }); return; }
      slidesProOcupado = true;
      try {
        const body = await readJsonBody(req, 256 * 1024);
        const gerar = kitDeps.slidesProGerar || gerarApresentacao;
        const r = await gerar(body, { env });
        const { caminho, ...publico } = r; // caminhos internos nunca saem do servidor
        const { caminhoWeb, ...semCaminhos } = publico;
        sendJson(res, 200, { ok: true, ...semCaminhos, downloadUrl: `/api/slides-pro/arquivo/${r.id}/${r.arquivo}`, ...(r.arquivoWeb ? { webUrl: `/api/slides-pro/arquivo/${r.id}/${r.arquivoWeb}` } : {}), ...(r.arquivoKit ? { kitUrl: `/api/slides-pro/arquivo/${r.id}/${r.arquivoKit}` } : {}) });
      } catch (e) {
        const msg = e?.issues ? e.issues.map((i) => i.message).join(' ') : String(e?.message || e);
        sendJson(res, 400, { erro: msg.slice(0, 400) });
      } finally {
        slidesProOcupado = false;
      }
      return;
    }
    // ---------- Revisão e aprovação humana por peça (src/slides-pro/producao.mjs) ----------
    if (req.method === 'GET' && pathname === '/api/slides-pro/revisoes') {
      const raiz = kitDeps.slidesDir || SLIDES_DIR;
      const lista = [];
      for (const nome of existsSync(raiz) ? await readdir(raiz) : []) {
        if (!/^[a-f0-9]{24}$/.test(nome)) continue;
        const st = await lerProducao(path.join(raiz, nome)).catch(() => null);
        if (st) lista.push({ id: nome, marca: st.marca, nome: st.nome, criadoEm: st.criadoEm, pecas: Object.keys(st.pecas).length, pendentes: resumoProducao(st).pendencias.length });
      }
      lista.sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
      sendJson(res, 200, { ok: true, revisoes: lista.slice(0, 30) });
      return;
    }
    {
      const m = pathname.match(/^\/api\/slides-pro\/([a-f0-9]{24})\/(revisao|entrega|pecas\/([a-z-]{2,20})\/(decisao|refinar|v\/(\d{1,3})\/([A-Za-z0-9._-]{1,120})))$/);
      if (m) {
        const dirG = path.join(kitDeps.slidesDir || SLIDES_DIR, m[1]);
        try {
          if (req.method === 'GET' && m[2] === 'revisao') {
            const st = await lerProducao(dirG);
            if (!st) { sendJson(res, 404, { erro: 'Esta geração não tem revisão (gere o kit de novo).' }); return; }
            sendJson(res, 200, { ok: true, id: m[1], ia: { texto: Object.keys(provedoresDisponiveis(env)).length > 0, visao: env.SVP_QA_IA === '1' && Object.keys(provedoresVisao(env)).length > 0 }, ...resumoProducao(st) });
            return;
          }
          if (req.method === 'GET' && m[2] === 'entrega') {
            const r = await entrega(dirG);
            res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${r.nome.replace(/[^A-Za-z0-9.-]/g, '')}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
            res.end(r.zip);
            return;
          }
          if (req.method === 'GET' && m[5]) {
            const file = caminhoVersao(dirG, m[3], m[5], m[6]);
            if (!file || !existsSync(file)) { sendJson(res, 404, { erro: 'Arquivo não encontrado.' }); return; }
            const ext = path.extname(file).toLowerCase();
            const tipo = { '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.html': 'text/html; charset=utf-8' }[ext] || 'application/octet-stream';
            res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
              ...(ext === '.html' || ext === '.svg' ? { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; font-src data:; sandbox allow-scripts" } : {}) });
            res.end(await readFile(file));
            return;
          }
          if (req.method === 'POST' && m[4] === 'decisao') {
            const body = await readJsonBody(req, 16 * 1024);
            sendJson(res, 200, { ok: true, id: m[1], ...(await decidir(dirG, m[3], body)) });
            return;
          }
          if (req.method === 'POST' && m[4] === 'refinar') {
            if (slidesProOcupado) { sendJson(res, 429, { erro: 'O servidor está gerando outro kit. Tente em alguns segundos.' }); return; }
            slidesProOcupado = true;
            try {
              const body = await readJsonBody(req, 32 * 1024);
              const disp = kitDeps.refinoClientes ? Object.fromEntries(Object.keys(kitDeps.refinoClientes).map((k) => [k, true])) : provedoresDisponiveis(env);
              const medidor = criarMedidor(env);
              const clientesKit = Object.keys(disp).length ? (kitDeps.refinoClientes || criarClientes({ env, fetchImpl: kitDeps.fetchImpl, medidor })) : null;
              const r = await refinar(dirG, m[3], body, { env, fetchImpl: kitDeps.fetchImpl, medidor, clientesKit, dispKit: disp, motion: kitDeps.motion, kitBuilder: kitDeps.kitBuilder });
              sendJson(res, 200, { ok: true, id: m[1], consumoRefino: medidor.resumo(), ...r });
            } finally { slidesProOcupado = false; }
            return;
          }
        } catch (e) {
          sendJson(res, e.status || 400, { erro: String(e?.message || e).slice(0, 400) });
          return;
        }
      }
    }
    {
      const m = req.method === 'GET' && pathname.match(/^\/api\/slides-pro\/arquivo\/([a-f0-9]{24})\/([A-Za-z0-9-]+\.(pptx|html|zip))$/);
      if (m) {
        const file = caminhoLote(m[1], m[2]);
        if (!file || !existsSync(file)) { sendJson(res, 404, { erro: 'Apresentação não encontrada.' }); return; }
        const baixar = urlObj.searchParams.get('baixar') === '1';
        res.writeHead(200, m[3] === 'html' ? {
          // Web animada: arquivo autossuficiente, isolado (sandbox) e sem acesso à rede.
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `${baixar ? 'attachment' : 'inline'}; filename="${m[2]}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; sandbox allow-scripts",
        } : {
          'Content-Type': m[3] === 'zip' ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'Content-Disposition': `attachment; filename="${m[2]}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(await readFile(file));
        return;
      }
    }

    if (req.method !== 'GET') {
      res.writeHead(405);
      res.end('Somente leitura');
      return;
    }

    if (pathname.startsWith('/api/campaigns/')) {
      const jobId = decodeURIComponent(pathname.slice('/api/campaigns/'.length));
      const job = activeQueue?.getJob(jobId);
      if (!job) {
        sendJson(res, 404, { erro: 'Campanha não encontrada.' });
        return;
      }
      sendJson(res, 200, job);
      return;
    }

    if (pathname === '/api/kits') {
      const page = Math.max(0, Number(urlObj.searchParams.get('page') || 0) || 0);
      const limit = 20;
      const rows = getStore().listKits(limit + 1, page * limit);
      const hasMore = rows.length > limit;
      const kits = rows.slice(0, limit).map((k) => ({
        ...k,
        downloadUrl: `/api/kits/${k.id}/zip`,
        liveAvailable: existsSync(path.join(publishDir, k.slug, 'index.html')),
      }));
      sendJson(res, 200, { kits, hasMore });
      return;
    }

    if (pathname.startsWith('/api/kits/')) {
      const rest = pathname.slice('/api/kits/'.length);
      const zipMatch = /^([^/]+)\/zip$/.exec(rest);
      if (zipMatch) {
        const id = zipMatch[1];
        const found = isKitId(id) ? getStore().getZip(id) : null;
        if (!found) {
          res.writeHead(404);
          res.end('Não encontrado');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="kit-${found.slug}.zip"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(found.data);
        return;
      }
      const socialMatch = /^([^/]+)\/social\/([\w.-]+\.png)$/.exec(rest);
      if (socialMatch) {
        const [, id, file] = socialMatch;
        const buf = isKitId(id) ? getStore().getFile(id, file) : null;
        if (!buf) {
          res.writeHead(404);
          res.end('Não encontrado');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(buf);
        return;
      }
      res.writeHead(404);
      res.end('Não encontrado');
      return;
    }

    if (pathname.startsWith('/published/')) {
      const file = publishedFile(pathname.slice('/published/'.length), { baseDir: publishDir });
      if (!file) {
        res.writeHead(404);
        res.end('Não encontrado');
        return;
      }
      res.writeHead(200, {
        'Content-Type': file.type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(file.data);
      return;
    }

    if (pathname === '/api/kit/catalog') {
      sendJson(res, 200, { categorias: CATEGORIES, pecas: KIT_PIECES, presets: PRESETS });
      return;
    }

    if (pathname === '/api/kit/history') {
      const limit = Number(urlObj.searchParams.get('limit') || 20) || 20;
      const lotes = getKitHistoryStore().listBatches(limit).map((b) => ({
        ...b,
        live_available: Boolean(b.live_url && existsSync(path.join(publishDir, b.slug, 'index.html'))),
      }));
      sendJson(res, 200, { ok: true, lotes });
      return;
    }

    if (pathname === '/api/acervo') {
      try {
        const catalogo = await lerAcervo();
        sendJson(res, 200, catalogo);
      } catch {
        sendJson(res, 503, { erro: 'Catálogo indisponível. Tente novamente.' });
      }
      return;
    }

    const route = routes.get(pathname);
    if (!route) {
      res.writeHead(404);
      res.end('Não encontrado');
      return;
    }

    try {
      const body = await readFile(new URL(route[0], import.meta.url));
      res.writeHead(200, {
        'Content-Type': route[1] + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; media-src 'self' https:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      });
      res.end(body);
    } catch {
      res.writeHead(500);
      res.end('Falha ao abrir arquivo');
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createServer().listen(port, bindHost, () =>
    console.log(
      `Studio Visual Pro • ativo em: http://${bindHost}:${port}\nPreview de campanha: http://${bindHost}:${port}/showcase\nCtrl+C encerra.`,
    ),
  );
}
