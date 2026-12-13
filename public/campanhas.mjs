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

function propostas(c, rascunho) {
  return el('div', { className: 'cp-props' }, ...ESTILOS.map(([estilo, nome]) => {
    const q = consulta(c.id), previa = `/api/campanhas/${c.id}/previa/${estilo}/feed?${q}`;
    const figura = el('figure', {},
      el('a', { href: previa, target: '_blank', rel: 'noopener' }, el('img', { ...(rascunho ? {} : { src: previa }), alt: `${c.nome}, proposta ${nome}`, loading: 'lazy' })),
      rascunho ? el('span', { className: 'muted', textContent: `${nome}: aprove para baixar` }) : el('a', { className: 'btn btn-secondary', href: `/api/campanhas/${c.id}/kit/${estilo}?${q}`, textContent: `Baixar kit ${nome}` }));
    if (rascunho) figura.querySelector('img').dataset.src = previa;
    return figura;
  }));
}

const FUNCAO_CURTA = (i) => `${i.funcao}${i.alerta ? ` · ${i.alerta}` : ''}`;

function enviarArquivos(c, lista, status) {
  return async () => {
    const arquivos = [...lista.files];
    const recusados = [];
    for (const [n, f] of arquivos.entries()) {
      status.textContent = `Enviando ${n + 1} de ${arquivos.length}: ${f.name}`;
      try { await api(`/api/campanhas/${c.id}/base?nome=${encodeURIComponent(f.name)}`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f }); }
      catch (e) { recusados.push(e.message); }
    }
    try {
      if (recusados.length < arquivos.length) await carregar();
      const alvo = document.querySelector(`#${c.id} [role=status]`) || status;
      alvo.textContent = recusados.join(' ');
    } catch (e) { status.textContent = e.message; }
  };
}

const SITUACAO = { ok: 'Aprovado', atencao: 'Atenção', reprovado: 'Reprovado' };

function mostrarLaudo(alvo, laudo) {
  const linhas = [...laudo.textos.map((t) => `${SITUACAO[t.nivel]}: ${t.texto}`), ...laudo.itens.filter((i) => i.situacao !== 'ok').map((i) => `${SITUACAO[i.situacao]}: ${i.nome} · ${i.motivos.join('; ')}`)];
  alvo.className = `cp-laudo ${laudo.situacao}`;
  alvo.replaceChildren(el('strong', { textContent: `Fiscal: ${SITUACAO[laudo.situacao]}. ${laudo.resumo}` }), el('ul', {}, ...linhas.map((x) => el('li', { textContent: x }))),
    el('small', { textContent: `Não verificado pelo fiscal: ${laudo.naoVerificado.join('; ')}.` }));
}

/** Testa antes; só baixa o kit definitivo se nada for reprovado. */
function botoesDeKit(c) {
  const laudo = el('div', { role: 'status' });
  const testar = el('button', { type: 'button', className: 'btn btn-secondary', textContent: 'Testar antes' });
  const gerar = el('button', { type: 'button', className: 'btn btn-primary', textContent: 'Gerar todo o kit' });
  const parecer = el('button', { type: 'button', className: 'btn btn-secondary', textContent: 'Parecer visual por IA (poucos centavos)' });
  const rodar = async (baixar) => {
    testar.disabled = gerar.disabled = true;
    laudo.className = 'muted'; laudo.textContent = 'O fiscal está testando os arquivos. A primeira vez pode levar alguns minutos.';
    try {
      const r = await api(`/api/campanhas/${c.id}/teste?${consulta(c.id)}`);
      mostrarLaudo(laudo, r);
      if (baixar && r.situacao !== 'reprovado') el('a', { href: `/api/campanhas/${c.id}/pack?${consulta(c.id)}`, download: '' }).click();
    } catch (e) { laudo.textContent = e.message; }
    testar.disabled = gerar.disabled = false;
  };
  testar.addEventListener('click', () => rodar(false));
  gerar.addEventListener('click', () => rodar(true));
  parecer.addEventListener('click', async () => {
    parecer.disabled = true; laudo.className = 'muted'; laudo.textContent = 'A IA está olhando as peças.';
    try {
      const r = await api(`/api/campanhas/${c.id}/parecer?${consulta(c.id)}`, { method: 'POST' });
      laudo.className = `cp-laudo ${r.problemas.some((p) => p.gravidade === 'alta') ? 'reprovado' : r.problemas.length ? 'atencao' : 'ok'}`;
      laudo.replaceChildren(el('strong', { textContent: `Parecer da IA: nota ${r.nota}. ${r.pecas.length} peças avaliadas.` }), el('ul', {}, ...r.problemas.map((p) => el('li', { textContent: `${p.gravidade}: ${p.peca} · ${p.problema}` }))),
        el('small', { textContent: 'É uma segunda opinião e pode errar. Quem libera é você.' }));
    } catch (e) { laudo.textContent = e.message; }
    parecer.disabled = false;
  });
  return [el('div', { className: 'cp-acoes' }, gerar, testar, parecer, el('a', { className: 'btn btn-secondary', href: `/?campanha=${c.id}`, textContent: 'Criar personalizado' })), laudo];
}

function cartao(c) {
  const status = el('p', { className: 'muted', role: 'status' });
  const temBase = c.base.length > 0;
  const rascunho = !temBase && !c.oficial && c.pronta && c.aprovada !== Number(versaoDe.get(c.id) || c.versoes.at(-1));
  const [selo, classe] = temBase ? ['Base oficial', 'ok'] : !c.pronta ? ['Falta a base', 'falta'] : rascunho ? ['Rascunho do motor', ''] : ['Aprovado por você', 'ok'];
  const arq = el('input', { type: 'file', multiple: true, accept: '.png,.jpg,.jpeg,.pdf,.mp4,.pptx', className: 'ctl' });
  arq.addEventListener('change', enviarArquivos(c, arq, status));
  const dep = departamentos.find((d) => d.id === c.departamento)?.nome || '';
  const logos = c.logos ? el('p', { className: 'muted', textContent: temBase ? 'Logos: as que vêm na arte oficial, sem alteração.' : `Logos para este pack: IASD ${c.logos.iasd ? 'ok' : 'falta'} · departamento ${c.logos.departamento ? 'ok' : 'falta'} · campanha ${c.logos.campanha ? 'ok' : 'falta'}` }) : null;
  const topo = el('header', {}, el('h2', { textContent: c.nome }), el('span', { className: `cp-selo ${classe}`, textContent: selo }),
    el('span', { className: 'muted', textContent: [dep, c.data, !c.confirmada && 'data a confirmar'].filter(Boolean).join(' · ') }));

  let corpo;
  if (temBase) {
    corpo = [el('div', { className: 'cp-base' }, ...c.base.map((i) => {
      const capa = el('span', { className: 'cp-capa', textContent: i.tipo === 'pptx' ? 'PowerPoint' : '' });
      if (i.tipo !== 'pptx') capa.style.backgroundImage = `url("/api/campanhas/${c.id}/base/${i.chave}/mini")`;
      const retirar = el('button', { type: 'button', className: 'cp-retirar', textContent: 'Retirar', ariaLabel: `Retirar ${i.nome}` });
      retirar.addEventListener('click', async () => {
        if (!confirm(`Retirar "${i.nome}" desta campanha? O arquivo fica guardado à parte.`)) return;
        try { await api(`/api/campanhas/${c.id}/retirar/${i.chave}`, { method: 'POST' }); await carregar(); } catch (e) { status.textContent = e.message; }
      });
      return el('div', { className: 'cp-item' }, el('a', { href: `/api/campanhas/${c.id}/base/${i.chave}`, target: '_blank', rel: 'noopener' }, capa, el('strong', { textContent: FUNCAO_CURTA(i) }), el('span', { className: 'muted', textContent: i.nome })), retirar);
    })), ...botoesDeKit(c)];
  } else {
    const outra = el('button', { type: 'button', className: 'btn btn-secondary', textContent: c.pronta ? 'Outro rascunho (cerca de US$ 0,14)' : 'Criar rascunho (cerca de US$ 0,14)' });
    outra.addEventListener('click', async () => {
      outra.disabled = true; status.textContent = 'Criando a arte, leva cerca de um minuto.';
      try { await api(`/api/campanhas/${c.id}/arte`, { method: 'POST' }); versaoDe.delete(c.id); await carregar(); }
      catch (e) { status.textContent = e.message; outra.disabled = false; }
    });
    const aprovar = rascunho ? el('button', { type: 'button', className: 'btn btn-primary', textContent: 'Aprovar esta arte' }) : null;
    aprovar?.addEventListener('click', async () => {
      try { await api(`/api/campanhas/${c.id}/aprovar?versao=${versaoDe.get(c.id) || c.versoes.at(-1)}`, { method: 'POST' }); await carregar(); }
      catch (e) { status.textContent = e.message; }
    });
    const versoes = c.versoes.length > 1 ? el('select', { className: 'ctl', ariaLabel: 'Versão da arte' }, ...c.versoes.map((v) => el('option', { value: v, textContent: `Arte ${v}` }))) : null;
    if (versoes) {
      versoes.value = versaoDe.get(c.id) || c.versoes.at(-1);
      versoes.addEventListener('change', () => { versaoDe.set(c.id, versoes.value); desenhar(); });
    }
    const ver = c.pronta ? el('details', { open: !rascunho }, el('summary', { textContent: rascunho ? 'Ver o rascunho do motor' : 'Ver as propostas' }), propostas(c, rascunho)) : null;
    if (ver) ver.addEventListener('toggle', () => { if (ver.open) for (const img of ver.querySelectorAll('img[data-src]')) { img.src = img.dataset.src; img.removeAttribute('data-src'); } });
    corpo = [el('p', { className: 'muted', textContent: 'Sem arte oficial. Adicione a base para o motor usar:' }), arq, ver,
      el('div', { className: 'cp-acoes' }, aprovar, el('a', { className: 'btn btn-secondary', href: `/?campanha=${c.id}`, textContent: 'Criar personalizado' }), versoes, outra)];
  }
  const mais = temBase ? el('details', {}, el('summary', { textContent: 'Adicionar mais arquivos à base' }), arq) : null;
  return el('article', { className: 'cp-camp', id: c.id }, topo, c.conflito ? el('p', { className: 'cp-alerta', textContent: c.conflito }) : null, logos, ...corpo, status, mais);
}

function desenhar() { $('cp-lista').replaceChildren(...[...campanhas].sort((a, b) => b.base.length - a.base.length).map(cartao)); }
async function carregar() { campanhas = (await api('/api/campanhas')).campanhas; desenhar(); await agendaCarregar(); }

// ---- Agenda cruzada ----
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const ORIGEM = { dsa: 'Divisão', uniao: 'União', local: 'Sede', educacao: 'Educação' };
const br = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
let agendaDados = { eventos: [], agendas: [], kits: {} };

function agendaDesenhar() {
  const f = { o: $('ag-origem').value, d: $('ag-dep').value, m: $('ag-mes').value };
  const lista = agendaDados.eventos.filter((e) => (!f.o || (f.o === 'padrao' ? e.campanha : e.origem === f.o)) && (!f.d || e.departamento === f.d) && (!f.m || e.inicio.slice(5, 7) === f.m));
  $('ag-resumo').textContent = agendaDados.agendas.length
    ? `${lista.length} de ${agendaDados.eventos.length} eventos. Agendas guardadas: ${agendaDados.agendas.map((a) => `${a.sede.toUpperCase()} ${a.ano}`).join(', ')}. Um padrão só é confirmado entre sedes quando houver mais agendas.`
    : 'Nenhuma agenda guardada ainda.';
  $('ag-lista').replaceChildren(...lista.map((e) => {
    const c = campanhas.find((x) => x.id === e.campanha);
    const dep = departamentos.find((d) => d.id === e.departamento)?.nome || 'Igreja (geral)';
    const situacao = c ? (c.base.length ? 'Pack oficial pronto' : 'Falta a base') : `Kit sugerido: ${(agendaDados.kits[e.tipo] || []).join(', ')}`;
    const q = new URLSearchParams({ tema: e.nome, quando: e.inicio === e.fim ? br(e.inicio) : `${br(e.inicio)} a ${br(e.fim)}`, dep: e.departamento });
    return el('li', {}, el('strong', { textContent: e.inicio === e.fim ? br(e.inicio) : `${br(e.inicio)} a ${br(e.fim)}` }),
      el('span', {}, el('strong', { textContent: e.nome }), el('small', { textContent: `${ORIGEM[e.origem]} · ${dep} · ${e.tipo} · ${e.sedes.join(', ')}` }), el('small', { textContent: situacao })),
      c ? el('a', { className: 'btn btn-secondary', href: `#${c.id}`, textContent: 'Ver pack' }) : el('a', { className: 'btn btn-secondary', href: `/?${q}`, textContent: 'Criar kit' }));
  }));
}

async function agendaCarregar() {
  agendaDados = await api(`/api/campanhas/agenda?sede=${encodeURIComponent(quem?.valores().sede || '')}`);
  agendaDesenhar();
}

(async () => {
  const o = await api('/api/iasd');
  departamentos = o.departamentos;
  quem = montarQuem($('cp-quem'), o, { classeCampo: 'field', classeControle: 'ctl' });
  // Aqui o departamento e a programação já vêm de cada campanha.
  for (const nome of ['departamento', 'programa']) $('cp-quem').querySelector(`[name=${nome}]`).closest('label').classList.add('cp-oculto');
  if (!o.temLogoOficial) $('cp-status').textContent = 'Sem a logo oficial no Cérebro, o nome de quem convida sai como texto.';
  $('ag-dep').replaceChildren(el('option', { value: '', textContent: 'Todos' }), ...departamentos.map((d) => el('option', { value: d.id, textContent: d.nome })));
  $('ag-mes').replaceChildren(el('option', { value: '', textContent: 'Ano inteiro' }), ...MESES.map((m, i) => el('option', { value: String(i + 1).padStart(2, '0'), textContent: m })));
  for (const id of ['ag-origem', 'ag-dep', 'ag-mes']) $(id).addEventListener('change', agendaDesenhar);
  $('cp-quem').querySelector('[name=sede]').addEventListener('change', agendaCarregar);
  $('cp-aplicar').addEventListener('click', () => { desenhar(); agendaCarregar(); });
  await carregar();
})().catch((e) => { $('cp-status').textContent = e.message; });
