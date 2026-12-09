// Vitrine das campanhas. Tudo que vem do servidor entra como texto, nunca como HTML.
import { montarQuem } from './quem.mjs';

const $ = (id) => document.getElementById(id);
const ESTILOS = [['epico', 'Épico'], ['editorial', 'Editorial'], ['impacto', 'Impacto']];
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter(Boolean)); return e; };
let quem = null, campanhas = [], departamentos = [];
const versaoDe = new Map();

async function api(url, opcoes) {
  const r = await fetch(url, opcoes);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erro || `Falha (${r.status})`);
  return j;
}

function consulta(id) {
  const { nivel, sede } = quem?.valores() || {};
  const q = new URLSearchParams({ nivel: nivel || '', sede: sede || '', igreja: $('cp-igreja').value, local: $('cp-local').value, quando: $('cp-quando').value, versao: versaoDe.get(id) || '' });
  return q.toString();
}

function propostas(c) {
  return el('div', { className: 'cp-props' }, ...ESTILOS.map(([estilo, nome]) => {
    const q = consulta(c.id), previa = `/api/campanhas/${c.id}/previa/${estilo}/feed?${q}`;
    return el('figure', {},
      el('a', { href: previa, target: '_blank', rel: 'noopener' }, el('img', { src: previa, alt: `${c.nome}, proposta ${nome}`, loading: 'lazy' })),
      el('a', { className: 'btn btn-secondary', href: `/api/campanhas/${c.id}/kit/${estilo}?${q}`, textContent: `Baixar kit ${nome}` }));
  }));
}

function cartao(c) {
  const status = el('p', { className: 'muted', role: 'status' });
  const outra = el('button', { type: 'button', className: 'btn btn-secondary', textContent: c.pronta ? 'Outra arte (cerca de US$ 0,14)' : 'Gerar propostas (cerca de US$ 0,14)' });
  outra.addEventListener('click', async () => {
    outra.disabled = true; status.textContent = 'Criando a arte, leva cerca de um minuto.';
    try { await api(`/api/campanhas/${c.id}/arte`, { method: 'POST' }); versaoDe.delete(c.id); await carregar(); }
    catch (e) { status.textContent = e.message; outra.disabled = false; }
  });
  const versoes = c.versoes.length > 1 && !c.oficial ? el('select', { className: 'ctl', ariaLabel: 'Versão da arte' }, ...c.versoes.map((v) => el('option', { value: v, textContent: `Arte ${v}` }))) : null;
  if (versoes) {
    versoes.value = versaoDe.get(c.id) || c.versoes.at(-1);
    versoes.addEventListener('change', () => { versaoDe.set(c.id, versoes.value); desenhar(); });
  }
  const oficial = el('details', {}, el('summary', { textContent: 'Usar a arte oficial' }), el('div', { className: 'cp-oficial' },
    ...[['alta', 'Fundo em pé, sem texto'], ['larga', 'Fundo deitado, sem texto'], ['titulo', 'Título oficial (PNG transparente)']].map(([tipo, rotulo]) => {
      const arq = el('input', { type: 'file', accept: tipo === 'titulo' ? 'image/png' : 'image/png,image/jpeg' });
      arq.addEventListener('change', async () => {
        const f = arq.files[0]; if (!f) return;
        status.textContent = 'Enviando.';
        try { await api(`/api/campanhas/${c.id}/oficial/${tipo}`, { method: 'POST', headers: { 'content-type': f.type }, body: f }); await carregar(); }
        catch (e) { status.textContent = e.message; }
      });
      return el('label', {}, rotulo, arq);
    })));
  const dep = departamentos.find((d) => d.id === c.departamento)?.nome || '';
  return el('article', { className: 'cp-camp', id: c.id },
    el('header', {}, el('h2', { textContent: c.nome }), el('span', { className: 'muted', textContent: [dep, c.data, !c.confirmada && 'data a confirmar', c.oficial && 'arte oficial'].filter(Boolean).join(' · ') })),
    c.pronta ? propostas(c) : el('p', { className: 'muted', textContent: 'Ainda sem arte.' }),
    el('div', { className: 'cp-acoes' }, el('a', { className: 'btn btn-primary', href: `/?campanha=${c.id}`, textContent: 'Criar personalizado' }), versoes, c.oficial ? null : outra),
    status, oficial);
}

function desenhar() { $('cp-lista').replaceChildren(...campanhas.map(cartao)); }
async function carregar() { campanhas = (await api('/api/campanhas')).campanhas; desenhar(); }

(async () => {
  const o = await api('/api/iasd');
  departamentos = o.departamentos;
  quem = montarQuem($('cp-quem'), o, { classeCampo: 'field', classeControle: 'ctl' });
  // Aqui o departamento e a programação já vêm de cada campanha.
  for (const nome of ['departamento', 'programa']) $('cp-quem').querySelector(`[name=${nome}]`).closest('label').classList.add('cp-oculto');
  if (!o.temLogoOficial) $('cp-status').textContent = 'Sem a logo oficial no Cérebro, o nome de quem convida sai como texto.';
  $('cp-aplicar').addEventListener('click', desenhar);
  await carregar();
})().catch((e) => { $('cp-status').textContent = e.message; });
