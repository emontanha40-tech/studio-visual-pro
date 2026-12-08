// Esquema do roteiro de slides (saída das IAs, entrada do motor). Ver docs/REGRAS-SLIDES-PRO.md §9.
import { z } from 'zod';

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

const base = { notas };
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

export const SlideSchema = z.discriminatedUnion('tipo', [Capa, Divisoria, Iphone, Chips, Cartoes, Fluxo, Duo, Destaque, Cta]);

export const RoteiroSchema = z.object({
  titulo: curto(80),
  marca: curto(40).default('AYON'),
  slides: z.array(SlideSchema).min(3).max(24),
});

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
  semente: z.number().int().min(0).max(1e9).optional(),
});
