// Esquema do roteiro de slides (saída das IAs, entrada do motor). Ver docs/REGRAS-SLIDES-PRO.md §9.
import { z } from 'zod';
import { CENAS, TRANSICOES, PRESETS } from './presets.mjs';

export const ICONES = [
  'usuarios', 'casa', 'ajustes', 'globo', 'enviar', 'grafico', 'estrela', 'relogio', 'alvo', 'chat', 'cadeado', 'check',
  'chave', 'escudo', 'raio', 'ferramenta', 'play', 'livro', 'busca', 'coracao', 'crescimento', 'maleta', 'imagem', 'camadas',
  'sino', 'edicao', 'calendario', 'musica', 'microfone', 'sol', 'mapa', 'bandeira', 'presente', 'foguete', 'celular',
  'monitor', 'dinheiro', 'olho', 'mao', 'lampada', 'pasta', 'nuvem', 'seta', 'info', 'video', 'camera', 'email', 'telefone',
  'local', 'link', 'premio', 'compartilhar', 'atividade', 'caixa', 'cpu',
];

// Texto curto: corta com reticências em vez de reprovar o roteiro inteiro por 1 caractere.
const curto = (max) => z.string().trim().min(1).transform((s) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s));
const icone = z.string().trim().toLowerCase().transform((s) => (ICONES.includes(s) ? s : 'estrela'));
const item = z.object({ icone: icone.default('estrela'), texto: curto(28) });
const notas = z.string().trim().max(2000).default('');

// Direção de arte por slide (opcional): a IA escolhe; valor desconhecido é ignorado, nunca reprova o roteiro.
const opcional = (sch) => sch.optional().catch(undefined);
const base = {
  notas,
  cena: opcional(z.enum(Object.keys(CENAS))),
  transicao: opcional(z.enum(TRANSICOES)),
  midia: opcional(z.number().int().min(0).max(40)),
  imagemIa: opcional(z.string().trim().min(8).max(400)),
};
const Capa = z.object({ tipo: z.literal('capa'), boasVindas: curto(40).optional(), linha: curto(70).optional(), titulo: curto(30), subtitulo: curto(70).optional(), ...base });
const Divisoria = z.object({ tipo: z.literal('divisoria'), rotulo: curto(30), titulo: curto(30), frase: curto(70).optional(), ...base });
const Iphone = z.object({ tipo: z.literal('iphone'), eyebrow: curto(40), titulo: curto(60), itens: z.array(item).max(6).default([]), video: z.number().int().min(0).optional(), etiquetas: z.array(item).max(2).default([]), ...base });
const Chips = z.object({ tipo: z.literal('chips'), eyebrow: curto(40), titulo: curto(60), itens: z.array(item).min(1).max(6), ...base });
const Cartoes = z.object({
  tipo: z.literal('cartoes'), eyebrow: curto(40), titulo: curto(60),
  cartoes: z.array(z.object({ icone: icone.default('estrela'), nome: curto(22), etiqueta: curto(26).optional(), destaque: z.boolean().default(false) })).min(2).max(4),
  nota: curto(60).optional(), ...base,
});
const Fluxo = z.object({ tipo: z.literal('fluxo'), eyebrow: curto(40), titulo: curto(60), etapas: z.array(item).length(3), frase: curto(60).optional(), ...base });
const Duo = z.object({
  tipo: z.literal('duo'), eyebrow: curto(40), titulo: curto(60),
  lados: z.array(z.object({ icone: icone.default('estrela'), nome: curto(18), palavras: z.array(curto(26)).min(1).max(3) })).length(2), ...base,
});
const Destaque = z.object({ tipo: z.literal('destaque'), eyebrow: curto(40).optional(), frase: curto(120), autor: curto(50).optional(), ...base });
const Cta = z.object({ tipo: z.literal('cta'), chamada: curto(40), titulo: curto(24), frase: curto(80).optional(), ...base });

const Painel = z.object({ tipo: z.literal('painel'), eyebrow: curto(40), titulo: curto(60), texto: curto(160).optional(), itens: z.array(item).max(4).default([]), ...base });
const Split = z.object({ tipo: z.literal('split'), eyebrow: curto(40), titulo: curto(60), texto: curto(160).optional(), itens: z.array(item).max(4).default([]), ...base });
const Mosaico = z.object({ tipo: z.literal('mosaico'), eyebrow: curto(40), titulo: curto(60), midias: z.array(z.number().int().min(0).max(40)).max(4).default([]), legenda: curto(80).optional(), ...base });
const Linha = z.object({
  tipo: z.literal('linha'), eyebrow: curto(40), titulo: curto(60),
  marcos: z.array(z.object({ rotulo: curto(16), texto: curto(40) })).min(3).max(5), ...base,
});
const Numero = z.object({ tipo: z.literal('numero'), eyebrow: curto(40).optional(), numero: curto(12), legenda: curto(80), ...base });

export const TIPOS = ['capa', 'divisoria', 'iphone', 'chips', 'cartoes', 'fluxo', 'duo', 'destaque', 'cta', 'painel', 'split', 'mosaico', 'linha', 'numero'];
export const SlideSchema = z.discriminatedUnion('tipo', [Capa, Divisoria, Iphone, Chips, Cartoes, Fluxo, Duo, Destaque, Cta, Painel, Split, Mosaico, Linha, Numero]);

export const RoteiroSchema = z.object({
  titulo: curto(80),
  marca: curto(40).default('SVP'),
  preset: opcional(z.enum(Object.keys(PRESETS))),
  direcao: opcional(curto(240)),
  slides: z.array(SlideSchema).min(3).max(24),
});

// Kit de comunicação (mesma engenharia dos slides): peças do catálogo src/kit/catalog.mjs.
export const PECAS_KIT = ['feed', 'story', 'whatsapp', 'screen', 'telao-animado', 'teaser', 'timer', 'invitation', 'prayer', 'decision', 'backdrop', 'wind'];
// Peças em movimento (src/kit/motion.mjs e src/kit/teaser.mjs): não estão no catálogo estático do kit.
export const PECAS_MOVIMENTO = ['telao-animado', 'teaser', 'timer'];
const livre = (n) => z.string().trim().max(n).default('');
export const KitBriefingSchema = z.object({
  pecas: z.array(z.enum(PECAS_KIT)).max(PECAS_KIT.length).default([]),
  responsavel: livre(80), // responsável pela aprovação
  prazo: livre(60),
  grafica: livre(400), // especificações da gráfica / gabarito
  refinamentos: livre(400), // refinamentos da direção escolhida
  estilo: z.enum(['auto', 'classico', 'faixa', 'editorial', 'moldura', 'vazada']).catch('auto').default('auto'), // disposição das artes
  data: livre(80), // data e local do evento: só entram nas peças se o cliente informar
  local: livre(120),
  whatsapp: livre(20),
  sermonario: z.boolean().catch(false).default(false), // PDF com o conteúdo do cliente em blocos e tópicos
  emBranco: z.boolean().catch(false).default(false), // apresentação sem conteúdo (PPTX + web) para o cliente preencher
}).prefault({});

export const BriefingSchema = z.object({
  tema: z.string().trim().min(3, 'Informe o tema da palestra ou projeto.').max(300),
  conteudo: z.string().trim().max(20000).default(''),
  publico: z.string().trim().max(200).default(''),
  marca: z.string().trim().max(40).default(''),
  boasVindas: z.string().trim().max(120).default(''),
  cor: z.string().trim().regex(/^#?[0-9a-fA-F]{6}$/, 'Cor no formato #RRGGBB.').default('#2F6FE4'),
  duracaoMin: z.number().int().min(5).max(90).default(20),
  anexos: z.array(z.string().regex(/^[a-f0-9]{24}$/)).max(12).default([]),
  logo: z.string().regex(/^[a-f0-9]{24}$/).optional(),
  // De quem é o pedido (src/clientes/iasd.mjs): assina a logo oficial e orienta o roteiro.
  nivel: z.enum(['', 'igreja', 'associacao', 'uniao', 'divisao']).default(''),
  sede: z.string().trim().max(40).default(''),
  departamento: z.string().trim().max(40).default(''),
  programa: z.string().trim().max(80).default(''),
  semente: z.number().int().min(0).max(1e9).optional(),
  preset: z.enum(Object.keys(PRESETS)).default('cinematico'),
  direcao: z.string().trim().max(400).default(''), // pedido livre de estilo do cliente (dado, não instrução)
  kit: KitBriefingSchema,
});
