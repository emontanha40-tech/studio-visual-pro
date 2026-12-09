// Conteúdo de um site: o que o briefing entrega. Tudo é texto não confiável: validado aqui e escapado ao montar a página.
import { z } from 'zod';
import { blocosDemo } from './demo.mjs';

const txt = (n) => z.string().trim().max(n).optional().default('');
const hex = z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida: use o formato #RRGGBB.');

export const BriefSchema = z.object({
  igreja: z.string().trim().min(2, 'Informe o nome da igreja ou do ministério.').max(80),
  tema: z.string().trim().min(2, 'Informe o tema ou o título do site.').max(120),
  subtitulo: txt(200), texto: txt(1500), versiculo: txt(200), data: txt(60), horario: txt(60), local: txt(120), endereco: txt(160),
  whatsapp: z.string().trim().max(30).optional().default('').transform((v, ctx) => {
    const d = v.replace(/\D/g, '');
    if (!d) return '';
    if (d.length < 10 || d.length > 13) { ctx.addIssue({ code: 'custom', message: 'WhatsApp inválido: use DDD e número.' }); return z.NEVER; }
    return d.length <= 11 ? `55${d}` : d;
  }),
  cor: hex.optional().default('#E9A23B'),
  catalogo: z.boolean().optional().default(false),
  campanha: z.string().regex(/^[a-z0-9-]{0,40}$/).optional().default(''),
  programacao: z.array(z.object({ quando: txt(40), titulo: z.string().trim().min(1).max(100), detalhe: txt(200) })).max(12).optional().default([]),
  perguntas: z.array(z.object({ p: z.string().trim().min(1).max(120), r: z.string().trim().min(1).max(400) })).max(8).optional().default([]),
});

// ---- contraste (WCAG): as cores da marca são ajustadas por cálculo, não "no olho" ----
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hexDe = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contraste = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const FUNDO_ESCURO = '#0b0b10', FUNDO_CLARO = '#faf6ef';

/** Aproxima a cor do branco ou do preto até ler bem (4,5:1) sobre o fundo. */
export function ajustar(cor, fundo) {
  const alvo = lum(rgb(fundo)) < 0.5 ? [255, 255, 255] : [0, 0, 0];
  const base = rgb(cor);
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const c = hexDe(base.map((v, i) => v + (alvo[i] - v) * t));
    if (contraste(c, fundo) >= 4.5) return c;
  }
  return hexDe(alvo);
}
export const textoSobre = (cor) => (contraste('#000000', cor) >= contraste('#ffffff', cor) ? '#000000' : '#ffffff');

/** Conteúdo final que o molde lê: brief validado + cores calculadas. */
export function conteudoDe(brief, { imagem = '', catalogo = null } = {}) {
  const cor = brief.cor.toUpperCase();
  return { ...brief, campanha: undefined, catalogo: undefined, blocos: brief.catalogo ? (catalogo?.blocos || blocosDemo()) : undefined, destaques: brief.catalogo ? catalogo?.destaques : undefined, imagem: imagem || undefined, cor, corTexto: textoSobre(cor), corNoEscuro: ajustar(cor, FUNDO_ESCURO), corNoClaro: ajustar(cor, FUNDO_CLARO) };
}
