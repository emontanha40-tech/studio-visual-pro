// Orquestrador do Gerador de Slides PRO: briefing + anexos (texto, áudio, mídia) → refino em blocos → direção de arte
// → cenas → PowerPoint animado + web animada (as duas a partir das MESMAS cenas).
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { BriefingSchema, RoteiroSchema, PECAS_MOVIMENTO } from './schema.mjs';
import { carregarAnexo, salvarAnexo, SLIDES_DIR, variante, salvarImagemIa } from './media.mjs';
import { quemE } from '../clientes/iasd.mjs';
import { assinaturaOficial } from '../cerebro/logo-oficial.mjs';
import { planejar, midiasDe, promptBaseLocal, provedoresDisponiveis, criarClientes } from './planner.mjs';
import { planejarKit, textosParaMotor, especificacoesMd, guiaIdentidadeHtml } from './kit.mjs';
import { renderTelaoAnimado, renderTemporizador } from '../kit/motion.mjs';
import { renderTeaser } from '../kit/teaser.mjs';
import { createZip } from '../kit/zip.mjs';
import { sermonarioHtml, sermonarioPdf, roteiroEmBranco } from './sermonario.mjs';
import { analisarModelo, blocoReferencia, unirPerfis, paletaRefDe } from './referencia.mjs';
import { tipografiaDoModelo } from './tipografia.mjs';
import { consultar as consultarCerebro, dirCerebro, REGRAS_FIXAS } from '../cerebro/cerebro.mjs';
import { escolherEstilo, NOMES_LAYOUT, pedeFotoVazada } from '../kit/estilos.mjs';
import { recortarPessoas } from '../kit/recorte.mjs';
import { buscarFotoBanco } from '../kit/photos.mjs';
import { buildKit } from '../kit/batch.mjs';
import { planejarCenas, necessidades, montar } from './layout.mjs';
import { escreverPptx, iconeData, ASSETS_PADRAO } from './pptx.mjs';
import { escreverWeb, fontesDe } from './web.mjs';
import { transcreverAudio, gerarImagem, limiteImagens, criarMedidor, criarClientesVisao } from './ia.mjs';
import { iniciarProducao } from './producao.mjs';
import { textoDoCliente } from './planner.mjs';

const run = promisify(execFile);
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'apresentacao';

async function medidaLogo(file) {
  const ffprobe = (process.env.FFMPEG_PATH || 'ffmpeg').replace(/ffmpeg$/, 'ffprobe');
  const { stdout } = await run(ffprobe, ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file]);
  const [w, h] = stdout.trim().split(',').map(Number);
  const k = Math.min(2.8 / w, 1.1 / h);
  return { path: file, w: w * k, h: h * k };
}

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4' };
async function dataUri(p) {
  if (p.startsWith('data:')) return p;
  return `data:${MIME[path.extname(p).toLowerCase()] || 'application/octet-stream'};base64,` + (await readFile(p)).toString('base64');
}

/** Áudios viram texto (transcrição pela porta de IA), guardada junto do anexo para não pagar duas vezes. */
async function transcrever(a, deps, avisos) {
  if (a.uso !== 'audio') return a;
  const cache = path.join(a.dir, 'texto.txt');
  if (a.texto) return { ...a, uso: 'texto', audio: true };
  try {
    const t = await transcreverAudio(await readFile(a.audio), 'audio/mpeg', { env: deps.env || process.env, fetchImpl: deps.fetchImpl });
    await writeFile(cache, t.texto);
    return { ...a, uso: 'texto', audio: true, texto: t.texto };
  } catch (e) {
    avisos.push(`Áudio "${a.nome}" não transcrito: ${String(e.message || e).slice(0, 160)}`);
    return { ...a, uso: 'ignorado' };
  }
}

/**
 * @param {object} entrada briefing bruto (validado aqui)
 * @param {object} [deps] { env, fetchImpl, clientes, roteiro } — `roteiro` pronto pula as IAs (uso pelo MCP/testes)
 */
export async function gerarApresentacao(entrada, deps = {}) {
  const b = BriefingSchema.parse(entrada);
  const env = deps.env || process.env;
  const inicio = Date.now();
  const medidor = deps.medidor || criarMedidor(env); // teto de tokens e consumo desta geração
  const tempos = {};
  const marcar = (etapa, t0) => { tempos[etapa] = Math.round((Date.now() - t0) / 100) / 10; };
  const semente = b.semente ?? Number.parseInt(randomBytes(4).toString('hex'), 16) % 1e9;
  const avisos = [];
  const brutos = await Promise.all(b.anexos.map(carregarAnexo));
  const anexos = [];
  for (const a of brutos) anexos.push(await transcrever(a, deps, avisos));
  // Regra da casa: pedido identificado usa a logo oficial com o nome de quem pede; logo anexada à mão tem prioridade.
  const quem = quemE({ ...b, igreja: b.marca });
  if (quem.nivel && quem.nivel !== 'igreja' && quem.assinatura) b.marca = quem.assinatura.slice(0, 40);
  if (quem.orientacao) b.direcao = [b.direcao, quem.orientacao].filter(Boolean).join('. ');
  let logoAnexo = b.logo ? await carregarAnexo(b.logo) : null;
  if (!logoAnexo && quem.nivel) {
    try {
      const png = await assinaturaOficial(quem.assinatura, { dir: deps.cerebroDir || dirCerebro(env) });
      if (png) logoAnexo = await carregarAnexo((await salvarAnexo(png, { nome: 'assinatura-oficial.png', mime: 'image/png', papel: 'logo' })).id);
      else avisos.push('Logo oficial ainda não cadastrada no Cérebro: as peças saíram só com o nome.');
    } catch (e) { avisos.push(`Logo oficial não aplicada: ${String(e.message).slice(0, 120)}`); }
  }
  // Modelos de referência: interpreta a engenharia visual (cache por modelo) e a entrega ao roteirizador como princípios, nunca como cópia.
  const modelos = brutos.filter((a) => a.uso === 'referencia');
  let tipo = null; // letra e margens do modelo no PPTX
  let paletaRef = null; // fundo/destaque do modelo, aplicados na paleta dos slides e do kit
  let perfilRef = null; // engenharia visual do modelo: orienta a disposição e a letra das artes
  // Cérebro: memória de estilo e regras da casa. Entra sozinho; um modelo anexado agora tem prioridade sobre a memória.
  let memoria = { perfil: null, bloco: '', estilo: '', referencias: 0, regras: 0 };
  try { memoria = await consultarCerebro(['artes', 'slides'], { dir: deps.cerebroDir || dirCerebro(env), tema: [b.tema, b.publico, b.direcao].filter(Boolean).join(' ') }); }
  catch (e) { avisos.push(`Cérebro indisponível nesta geração: ${String(e.message).slice(0, 120)}`); }
  const perfis = [];
  if (modelos.length) {
    const visao = deps.visao || criarClientesVisao({ env, medidor });
    for (const m of modelos) {
      try { const r = await analisarModelo(m.id, { visao }); perfis.push(r.perfil); avisos.push(`Modelo de referência "${m.nome}" interpretado (${r.perfil.origem}${r.cache ? ', em cache' : ''}).`, ...(r.avisos || [])); }
      catch (e) { avisos.push(`Modelo de referência "${m.nome}" não pôde ser interpretado: ${String(e.message).slice(0, 160)}`); }
    }
  }
  if (memoria.perfil) perfis.push(memoria.perfil);
  if (perfis.length) {
    const perfil = perfis.reduce((a, p) => unirPerfis(a, p));
    b.perfilVisual = blocoReferencia(perfil);
    paletaRef = paletaRefDe(perfil);
    tipo = tipografiaDoModelo(perfil);
    if (tipo) avisos.push(`Letra e margens do modelo aplicadas nos slides: ${tipo.origem}.`);
    perfilRef = perfil;
    // Cor de marca escolhida pelo cliente prevalece no destaque; o fundo e a estrutura tonal vêm do modelo.
    const corCliente = String(entrada?.cor || '').toLowerCase().replace('#', '');
    if (paletaRef && corCliente && corCliente !== '2f6fe4') delete paletaRef.destaque;
    if (paletaRef) avisos.push(`Paleta do modelo aplicada: ${[paletaRef.fundo && `fundo ${paletaRef.fundo}`, paletaRef.destaque && `destaque ${paletaRef.destaque}`].filter(Boolean).join(', ') || 'só o matiz'}.`);
  }
  b.perfilVisual = [b.perfilVisual, memoria.bloco, REGRAS_FIXAS].filter(Boolean).join('\n\n');
  if (memoria.referencias || memoria.regras) avisos.push(`Cérebro aplicado: ${memoria.referencias} referência(s) e ${memoria.regras} regra(s).`);
  const comEstilo = (cena) => (memoria.estilo ? `${cena}. Estilo visual: ${memoria.estilo}` : cena);

  let roteiro, rastro, refinado = '';
  if (deps.roteiro) {
    roteiro = RoteiroSchema.parse(deps.roteiro);
    rastro = { refino: null, roteiro: 'fornecido', avisos: [] };
  } else {
    const t0 = Date.now();
    ({ roteiro, rastro, refinado } = await planejar(b, anexos, { ...deps, env, preset: b.preset, medidor }));
    marcar('roteiro', t0);
  }
  rastro.avisos.unshift(...avisos);
  const promptBase = refinado || promptBaseLocal(b, roteiro); // modelo base 1: sempre entregue, para conferir e reaproveitar

  const id = randomBytes(12).toString('hex');
  const dir = path.join(SLIDES_DIR, id);
  await mkdir(dir, { recursive: true });
  const midias = midiasDe(anexos);

  // Fundos por IA (hub de IAs ou chave direta), só onde a direção de arte pediu e não há mídia do cliente.
  let restantes = limiteImagens(env);
  for (const s of roteiro.slides) {
    if (!restantes || !s.imagemIa || s.midia !== undefined) continue;
    try {
      const im = await gerarImagem(comEstilo(s.imagemIa), { env, fetchImpl: deps.fetchImpl });
      midias.push(await salvarImagemIa(im.bytes, dir, `ia-${midias.length}`));
      s.midia = midias.length - 1; s.cena = 'foto'; restantes--;
      rastro.imagens = (rastro.imagens || 0) + 1;
    } catch (e) { rastro.avisos.push('Imagem por IA: ' + String(e.message || e).slice(0, 160)); restantes = 0; }
  }

  const preset = b.preset || roteiro.preset;
  const plano = planejarCenas(roteiro, { preset, semente, midias });
  const prontas = new Map();
  for (const { i, uso } of necessidades(plano)) {
    try { prontas.set(`${i}:${uso}`, await variante({ ...midias[i], dir: midias[i].dir || path.join(dir, `m${i}`) }, uso, path.join(dir, 'midia'))); }
    catch (e) { rastro.avisos.push(`Mídia "${midias[i].nome}" não preparada: ${String(e.message || e).slice(0, 120)}`); }
  }
  const logo = logoAnexo?.logo ? await medidaLogo(logoAnexo.logo) : null;
  const cor = b.cor.startsWith('#') ? b.cor : '#' + b.cor;
  const cena = montar(roteiro, { cor, semente, plano, midia: (i, uso) => prontas.get(`${i}:${uso}`) || null, logo, icone: iconeData, assets: ASSETS_PADRAO, paletaRef, tipo });

  const pptx = await escreverPptx(cena);
  const fontes = new Map();
  for (const p of fontesDe(cena)) fontes.set(p, await dataUri(p));
  for (const sl of cena.slides) for (const el of sl.els) if (el.o.capa && !fontes.has(el.o.capa)) fontes.set(el.o.capa, await dataUri(el.o.capa));
  const html = escreverWeb(cena, (p) => fontes.get(p) || p);

  const nome = slug(roteiro.titulo);
  const arquivo = `${nome}.pptx`, arquivoWeb = `${nome}.html`;
  await writeFile(path.join(dir, arquivo), pptx);
  await writeFile(path.join(dir, arquivoWeb), html);
  await writeFile(path.join(dir, 'prompt-base.txt'), promptBase);

  // Kit de comunicação: mesma mensagem (prompt base + roteiro), mesma identidade (paleta, logo oficial, foto do cliente).
  let arquivoKit = null, kitResumo = null, revisao = null;
  if (b.kit.pecas.length) {
    try {
      const disp = deps.roteiro && !deps.clientes ? {} : deps.clientes ? Object.fromEntries(Object.keys(deps.clientes).map((k) => [k, true])) : provedoresDisponiveis(env);
      const clientes = Object.keys(disp).length ? (deps.clientes || criarClientes({ env, fetchImpl: deps.fetchImpl, medidor })) : null;
      let t0 = Date.now();
      const { textos, rastro: rk } = await planejarKit(b, roteiro, promptBase, anexos, { clientes, env, disp });
      marcar('textos_kit', t0);
      t0 = Date.now();
      rastro.avisos.push(...rk.avisos);
      const marca = b.marca || roteiro.marca || b.tema;
      const hex = (v) => '#' + String(v).replace('#', '');
      const P = cena.paleta;
      const logoUri = logoAnexo?.logo ? 'data:image/png;base64,' + (await readFile(logoAnexo.logo)).toString('base64') : null;
      const fotos = anexos.filter((a) => a.uso === 'midia' && a.tipo === 'imagem' && a.imagem);
      const foto = fotos.find((a) => a.w > a.h) || fotos[0]; // foto em pé também vale (antes era descartada sem aviso)
      if (fotos.length > 1) rastro.avisos.push(`O kit usa 1 foto (${fotos.length} enviadas): as demais ficam só na apresentação.`);
      const especMd = especificacoesMd(b, textos, { marca });
      const capa = roteiro.slides.find((x) => x.tipo === 'capa') || {};
      const cores = { bg: hex(P.tinta), surface: hex(P.marinho), primary: hex(P.destaque), accent: hex(P.destaqueClaro), text: '#ffffff', muted: hex(P.textoClaro) };
      const logoOficial = logo && logoUri ? { uri: logoUri, w: logo.w, h: logo.h } : null;
      let fotoCliente = foto ? { bytes: await readFile(foto.imagem), mime: 'image/jpeg', source: 'cliente', credit: 'Foto enviada pelo cliente' } : null;
      let fotoPath = foto?.imagem || null;
      const querFoto = b.kit.pecas.some((id) => !['slide-fundo', 'screen'].includes(id));
      if (!fotoCliente && querFoto && limiteImagens(env) > 0) { // sem foto do cliente: imagem por IA, vertical para as artes
        try {
          const im = await gerarImagem(comEstilo(capa.imagemIa || `cenário que represente o tema: ${b.tema}`), { env, fetchImpl: deps.fetchImpl, proporcao: '4:5' });
          fotoCliente = { bytes: im.bytes, mime: im.mime, source: 'ia', credit: 'Imagem criada por IA' };
          fotoPath = path.join(dir, im.mime === 'image/png' ? 'foto-ia.png' : 'foto-ia.jpg');
          await writeFile(fotoPath, im.bytes);
          rastro.imagens = (rastro.imagens || 0) + 1;
          rastro.avisos.push('Sem foto anexada: a imagem das artes foi criada por IA. Confira antes de publicar.');
        } catch (e) { rastro.avisos.push('Imagem das artes por IA não criada: ' + String(e.message || e).slice(0, 160)); }
      }
      if (!fotoCliente) { // sem foto do cliente: busca automática em banco gratuito (só com PEXELS_API_KEY)
        const banco = await buscarFotoBanco(capa.imagemIa || b.tema, { env, fetchImpl: deps.fetchImpl, semente });
        if (banco) {
          fotoCliente = banco;
          fotoPath = path.join(dir, 'foto-banco.jpg');
          await writeFile(fotoPath, banco.bytes);
          rastro.avisos.push(`Sem foto anexada: usei uma foto de banco gratuito (${banco.credit}). Confira se combina antes de publicar.`);
        }
      }
      // Foto vazada: pedida (estilo ou texto do pedido) e só com foto do CLIENTE; sem recorte local, cai na Moldura com aviso.
      let preferencia = b.kit.estilo;
      if (pedeFotoVazada(b.direcao) && preferencia === 'auto') preferencia = 'vazada';
      if (preferencia === 'vazada') {
        const rec = fotoCliente?.source === 'cliente' ? await (deps.recorte || recortarPessoas)(fotoCliente.bytes, { env }) : { erro: 'Foto vazada exige uma foto enviada pelo cliente.' };
        if (rec.png) fotoCliente = { ...fotoCliente, recorte: { bytes: rec.png, w: rec.w, h: rec.h } };
        else { rastro.avisos.push(`${rec.erro} Usei a disposição Moldura.`); preferencia = 'moldura'; }
      }
      const base = {
        marca, nicho: b.tema, slogan: capa.titulo || roteiro.titulo, subtitulo: capa.subtitulo || b.tema, cores,
        data: b.kit.data, local: b.kit.local, whatsapp: b.kit.whatsapp, textos: textosParaMotor(textos), logoOficial,
        estiloArte: escolherEstilo({ perfil: perfilRef, semente, preferencia }),
      };
      if (b.kit.pecas.some((id) => ['feed', 'story', 'whatsapp'].includes(id))) {
        rastro.avisos.push(`Artes na disposição "${NOMES_LAYOUT[base.estiloArte.layout]}" (${base.estiloArte.origem}).`);
      }
      // Peças em movimento: cada uma isolada (falha vira aviso, o resto do kit sai).
      const movimento = [];
      const mov = deps.motion || { renderTelaoAnimado, renderTemporizador, renderTeaser };
      const tx = (id) => textos.pecas[id] || {};
      if (b.kit.pecas.includes('telao-animado')) {
        try {
          const t = tx('telao-animado');
          const r = await mov.renderTelaoAnimado({ cores, marca, titulo: t.titulo || base.slogan, subtitulo: t.subtitulo || '', logoUri, foto: fotoCliente, semente });
          movimento.push({ id: 'telao-animado', name: 'projecao/telao-animado-1920x1080.html', data: r.html }, { id: 'telao-animado', name: 'projecao/telao-animado-1920x1080.mp4', data: r.mp4 });
        } catch (e) { rastro.avisos.push('Telão animado não gerado: ' + String(e.message || e).slice(0, 160)); }
      }
      if (b.kit.pecas.includes('timer')) {
        try {
          const t = tx('timer');
          const r = await mov.renderTemporizador({ cores, marca, titulo: t.titulo || 'Começamos em', subtitulo: t.subtitulo || base.slogan, logoUri, foto: fotoCliente, semente, segundos: 120 });
          movimento.push({ id: 'timer', name: 'video/temporizador-2min-1920x1080.html', data: r.html }, { id: 'timer', name: 'video/temporizador-2min-1920x1080.mp4', data: r.mp4 });
        } catch (e) { rastro.avisos.push('Temporizador não gerado: ' + String(e.message || e).slice(0, 160)); }
      }
      if (b.kit.pecas.includes('teaser')) {
        try {
          const t = tx('teaser');
          const mp4 = await mov.renderTeaser({ ...base, beneficios: t.apoio || [], cta: t.cta || '', fotoCliente }, '16:9');
          movimento.push({ id: 'teaser', name: 'video/teaser-60s-16x9.mp4', data: mp4 });
        } catch (e) { rastro.avisos.push('Teaser não gerado: ' + String(e.message || e).slice(0, 160)); }
      }
      const extras = [
        { name: `apresentacao/${arquivo}`, data: pptx }, { name: `apresentacao/${arquivoWeb}`, data: html },
        { name: 'apresentacao/prompt-base.txt', data: promptBase },
        ...movimento,
        { name: 'kit/ESPECIFICACOES.md', data: especMd },
        { name: 'kit/kit.json', data: JSON.stringify({ briefing_kit: b.kit, textos }, null, 2) },
        { name: 'brand/identidade.html', data: guiaIdentidadeHtml({ marca, paleta: P, logoUri, direcao: b.direcao || roteiro.direcao, promptBase }) },
        ...(logoUri ? [{ name: 'brand/logo-oficial.png', data: await readFile(logoAnexo.logo) }] : []),
      ];
      marcar('movimento', t0);
      t0 = Date.now();
      const estaticas = b.kit.pecas.filter((id) => !PECAS_MOVIMENTO.includes(id));
      // Peças estáticas com o ciclo de QA de geometria ligado (gerar → avaliar → corrigir → reavaliar).
      const r = estaticas.length
        ? await (deps.kitBuilder || buildKit)({ ...base, pieces: estaticas, extras }, { photoResolver: async () => fotoCliente, qa: {} })
        : { zip: createZip([...extras, { name: 'manifesto.json', data: JSON.stringify({ gerado_em: new Date().toISOString(), marca, pecas: [], movimento: movimento.map((m) => m.name) }, null, 2) }]), manifest: { pecas: [] }, entries: [] };
      marcar('pecas', t0);
      arquivoKit = `${nome}-kit.zip`;
      let zipKit = r.zip;
      if (r.entries) {
        // Produção com versões: QA por IA (se ligado, com teto), correção automática e PROVA aguardando aprovação humana.
        t0 = Date.now();
        const porId = {};
        for (const m of movimento) (porId[m.id] ||= []).push({ name: m.name, data: m.data });
        const prod = await iniciarProducao({
          dir, nome, marca, semente, textos, extras: extras.filter((e) => !movimento.some((m) => m.name === e.name)), lote: { entries: r.entries, manifest: r.manifest },
          movimento: Object.entries(porId).map(([id, arquivos]) => ({ id, arquivos })),
          base: { ...base, fotoCliente: undefined }, fotoPath,
          contexto: { promptBase, tema: b.tema, marca, textoCliente: [textoDoCliente(b, anexos), b.kit.data, b.kit.local, b.kit.whatsapp].join('\n').slice(0, 20000) },
        }, { env, fetchImpl: deps.fetchImpl, medidor, motion: deps.motion, kitBuilder: deps.kitBuilder, clientesKit: clientes, dispKit: disp, clientesVisao: deps.clientesVisao });
        zipKit = prod.zip;
        marcar('qa_e_versoes', t0);
        revisao = Object.fromEntries(Object.entries(prod.estado.pecas).map(([id, p]) => { const v = p.versoes.at(-1); return [id, { versoes: p.versoes.length, qa: v.qa.status, nota: v.qa.nota }]; }));
      }
      await writeFile(path.join(dir, arquivoKit), zipKit);
      await writeFile(path.join(dir, 'kit-especificacoes.md'), especMd);
      kitResumo = { pecas: b.kit.pecas, provedor: rk.provedor, arquivos: r.manifest.pecas.length + movimento.length };
    } catch (e) {
      rastro.avisos.push('Kit não gerado: ' + String(e.message || e).slice(0, 200));
    }
  }

  // Entrega ao cliente: sermonário (PDF), apresentação em branco e preenchida, juntos em uma pasta organizada.
  let arquivoEntrega = null;
  if (b.kit.sermonario || b.kit.emBranco) {
    try {
      const itens = [];
      if (b.kit.sermonario) {
        const pdf = await sermonarioPdf(sermonarioHtml({ roteiro, marca: roteiro.marca, tema: b.tema, publico: b.publico, data: b.kit.data, local: b.kit.local, conteudoOriginal: b.conteudo, cor }));
        itens.push({ name: '1-sermonario/sermonario.pdf', data: pdf });
      }
      if (b.kit.emBranco) {
        const rb = roteiroEmBranco(roteiro, { marca: roteiro.marca });
        const pb = planejarCenas(rb, { preset, semente, midias: [] });
        const cb = montar(rb, { cor, semente, plano: pb, midia: () => null, logo, icone: iconeData, assets: ASSETS_PADRAO, paletaRef, tipo });
        const fb = new Map();
        for (const p of fontesDe(cb)) fb.set(p, await dataUri(p));
        itens.push({ name: `2-apresentacao-em-branco/${nome}-em-branco.pptx`, data: await escreverPptx(cb) });
        itens.push({ name: `2-apresentacao-em-branco/${nome}-em-branco.html`, data: escreverWeb(cb, (p) => fb.get(p) || p) });
      }
      itens.push({ name: `3-apresentacao-preenchida/${arquivo}`, data: pptx }, { name: `3-apresentacao-preenchida/${arquivoWeb}`, data: html });
      itens.push({ name: 'LEIAME.txt', data: 'Entrega\n1-sermonario: base de conteúdo em blocos e tópicos, com o texto original no fim.\n2-apresentacao-em-branco: mesma identidade e estrutura, sem conteúdo, para editar.\n3-apresentacao-preenchida: conteúdo compactado em slides.\nConfira citações bíblicas e dados antes de usar: nada foi acrescentado além do que foi enviado.\n' });
      arquivoEntrega = `${nome}-entrega.zip`;
      await writeFile(path.join(dir, arquivoEntrega), createZip(itens));
    } catch (e) {
      rastro.avisos.push('Entrega ao cliente não gerada: ' + String(e.message || e).slice(0, 200));
    }
  }
  const resumo = {
    id, arquivo, arquivoWeb, arquivoKit, arquivoEntrega, kit: kitResumo, revisao, semente,
    consumo: medidor.resumo(), tempos: { ...tempos, total: Math.round((Date.now() - inicio) / 100) / 10 }, preset: preset || 'cinematico', bytes: pptx.length, criadoEm: new Date().toISOString(),
    provedores: { refino: rastro.refino, roteiro: rastro.roteiro }, promptBase: promptBase.slice(0, 8000), imagensIa: rastro.imagens || 0, avisos: rastro.avisos,
    slides: roteiro.slides.map((s, k) => ({ tipo: s.tipo, titulo: s.titulo || s.frase || s.chamada || s.numero, cena: plano[k].cena, transicao: plano[k].transicao })),
  };
  await writeFile(path.join(dir, 'roteiro.json'), JSON.stringify({ briefing: { ...b, conteudo: b.conteudo.slice(0, 2000) }, promptBase, roteiro, plano, resumo }, null, 1));
  return { ...resumo, caminho: path.join(dir, arquivo), caminhoWeb: path.join(dir, arquivoWeb) };
}

export function caminhoLote(id, arquivo) {
  if (!/^[a-f0-9]{24}$/.test(id) || !/^[A-Za-z0-9-]+\.(pptx|html|zip)$/.test(arquivo)) return null;
  return path.join(SLIDES_DIR, id, arquivo);
}
