// Fábrica Adobe — receitas dos modelos (Fatia F1).
// Uma RECEITA descreve um modelo comprado (Envato etc.) já aprovado pelo proprietário: qual programa abre o arquivo
// (After Effects ou Photoshop), qual composição/documento sai pronto e onde entra cada texto, foto, vídeo, cor e trilha.
// O SVP só escolhe entre receitas aprovadas; a fábrica (computador com Adobe) preenche e renderiza.
// Os arquivos do modelo ficam na biblioteca da fábrica (fora do Git): nunca publicar nem redistribuir os originais.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DIR_RECEITAS = path.join(RAIZ, 'knowledge', 'fabrica', 'receitas');

// Peças que a fábrica pode produzir (mesmos nomes usados nos kits do SVP quando existem).
export const PECAS_FABRICA = ['vinheta', 'telao', 'teaser', 'temporizador', 'abertura', 'lower-third', 'feed', 'story', 'banner', 'cartaz', 'whatsapp', 'capa-video'];

// Campos que um espaço de texto pode ler da ordem (vindos do briefing já revisado ou do planejamento da IA).
export const CAMPOS_TEXTO = ['tema', 'subtitulo', 'frase', 'versiculo', 'marca', 'data', 'local', 'horario', 'contato', 'palavras', 'chamada', 'pregador'];
// Fontes de mídia: logo e fotos/vídeos enviados, na ordem em que o cliente mandou.
export const CAMPOS_MIDIA = ['logo', 'foto', 'video', 'trilha'];

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{1,59}$/, 'id: minúsculas, números e hífen');
const nomeCamada = z.string().min(1).max(120);

const slotTexto = z.object({
  id, tipo: z.literal('texto'), camada: nomeCamada, campo: z.enum(CAMPOS_TEXTO),
  indice: z.number().int().min(0).max(30).optional(), // para "palavras": qual palavra da lista
  max: z.number().int().min(1).max(400), obrigatorio: z.boolean().default(false), maiusculas: z.boolean().default(false),
});
const slotMidia = z.object({
  id, tipo: z.enum(['imagem', 'video', 'audio']), camada: nomeCamada, campo: z.enum(CAMPOS_MIDIA),
  indice: z.number().int().min(0).max(60).default(0), obrigatorio: z.boolean().default(false),
  // imagem pode receber foto ou o primeiro quadro de vídeo? Não: a fábrica usa o tipo pedido; vídeo curto repete (loop).
});
const slotCor = z.object({
  id, tipo: z.literal('cor'), camada: nomeCamada, efeito: z.string().max(120).optional(),
  papel: z.enum(['primaria', 'secundaria', 'destaque', 'fundo', 'texto']),
});
export const SlotSchema = z.discriminatedUnion('tipo', [slotTexto, slotMidia.extend({ tipo: z.literal('imagem') }), slotMidia.extend({ tipo: z.literal('video') }), slotMidia.extend({ tipo: z.literal('audio') }), slotCor]);

export const ReceitaSchema = z.object({
  id, nome: z.string().min(2).max(120), peca: z.enum(PECAS_FABRICA),
  app: z.enum(['after-effects', 'photoshop']),
  arquivo: z.string().min(3).max(240).refine((p) => !p.includes('..') && !path.isAbsolute(p) && !/^[a-z]:/i.test(p), 'arquivo: caminho relativo à biblioteca, sem ".."'),
  composicao: z.string().min(1).max(160).optional(), // After Effects: composição final que vai para o render
  saida: z.object({
    formato: z.enum(['mp4', 'mov', 'png', 'jpg']), largura: z.number().int().min(64).max(8192), altura: z.number().int().min(64).max(8192),
    duracaoSeg: z.number().min(0.5).max(600).optional(),
  }),
  slots: z.array(SlotSchema).min(1).max(120),
  licenca: z.object({ fonte: z.string().min(2).max(60), item: z.string().max(300).optional(), autor: z.string().max(120).optional(), observacao: z.string().max(400).optional() }),
  status: z.enum(['rascunho', 'testada', 'aprovada']).default('rascunho'),
  observacoes: z.string().max(1200).optional(),
}).superRefine((r, ctx) => {
  const ids = new Set();
  for (const s of r.slots) { if (ids.has(s.id)) ctx.addIssue({ code: 'custom', message: `slot repetido: ${s.id}` }); ids.add(s.id); }
  if (r.app === 'after-effects' && !r.composicao) ctx.addIssue({ code: 'custom', message: 'After Effects precisa da composição final' });
  const video = ['mp4', 'mov'].includes(r.saida.formato);
  if (r.app === 'photoshop' && video) ctx.addIssue({ code: 'custom', message: 'Photoshop só exporta imagem (png/jpg)' });
  if (video && !r.saida.duracaoSeg) ctx.addIssue({ code: 'custom', message: 'vídeo precisa de duracaoSeg' });
});

export function validarReceita(obj) {
  const r = ReceitaSchema.safeParse(obj);
  if (!r.success) throw Object.assign(new Error('Receita inválida: ' + r.error.issues.map((i) => `${i.path.join('.') || '-'} ${i.message}`).join('; ')), { status: 400 });
  return r.data;
}

/** Lê todas as receitas *.json da pasta. Uma receita quebrada não derruba as outras: vai para `erros`. */
export function carregarReceitas(dir = DIR_RECEITAS) {
  const receitas = [], erros = [];
  if (!fs.existsSync(dir)) return { receitas, erros };
  for (const nome of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    try { receitas.push(validarReceita(JSON.parse(fs.readFileSync(path.join(dir, nome), 'utf8')))); }
    catch (e) { erros.push({ arquivo: nome, erro: String(e.message).slice(0, 400) }); }
  }
  const vistos = new Set();
  for (const r of receitas) { if (vistos.has(r.id)) erros.push({ arquivo: r.id, erro: 'id repetido' }); vistos.add(r.id); }
  return { receitas, erros };
}
