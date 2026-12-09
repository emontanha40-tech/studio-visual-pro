import { montarQuem } from './quem.mjs';
// Página do cliente. Todo texto vindo do servidor entra por textContent/value (nunca como HTML).
const $ = (s) => document.querySelector(s);
const token = location.pathname.split('/').pop();
const msg = (t, ok = false) => { const m = $('#msg'); m.textContent = t; m.hidden = !t; m.classList.toggle('ok', ok); };
const MB = 1048576;
let editavel = true;
function lista(anexos) {
  const ul = $('#lista-arq'); ul.replaceChildren();
  for (const a of anexos) {
    const li = document.createElement('li'); const t = document.createElement('span'); t.textContent = `${a.nome} · ${(a.tamanho / MB).toFixed(1)} MB`; li.append(t);
    if (editavel) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Remover'; b.setAttribute('aria-label', `Remover ${a.nome}`);
      b.addEventListener('click', async () => { await fetch(`/api/b/${encodeURIComponent(token)}/anexos/${a.id}/remover`, { method: 'POST' }); await recarregarAnexos(); }); li.append(b); }
    ul.append(li);
  }
}
async function recarregarAnexos() { const j = await (await fetch(`/api/b/${encodeURIComponent(token)}`)).json(); lista(j.anexos || []); }
$('#arq').addEventListener('change', async (e) => {
  const am = $('#arq-msg'); const erros = [];
  for (const f of [...e.target.files]) {
    am.textContent = `Enviando ${f.name}…`;
    try {
      const r = await fetch(`/api/b/${encodeURIComponent(token)}/anexos`, { method: 'POST', headers: { 'x-nome-arquivo': encodeURIComponent(f.name), 'content-type': 'application/octet-stream' }, body: f });
      if (!r.ok) erros.push(`${f.name}: ${(await r.json().catch(() => ({}))).erro || 'não enviado'}`);
    } catch { erros.push(`${f.name}: sem conexão`); }
  }
  e.target.value = ''; am.textContent = erros.length ? erros.join(' · ') : 'Arquivos enviados.';
  await recarregarAnexos();
});
let quem = null;
// Prévia para a equipe ver o que o cliente recebe: mesmos campos, sem ler nem gravar nada.
const PREVIA = token === 'previa-briefing';
async function carregar() {
  if (PREVIA) {
    const q = new URLSearchParams(location.search);
    $('#titulo').textContent = q.get('projeto') || 'Nome do projeto';
    $('#f').hidden = false;
    $('#cliente').textContent = `Cliente: ${q.get('cliente') || 'Nome da igreja'}`;
    quem = montarQuem($('#quem'), await (await fetch('/api/iasd')).json());
    for (const e of $('#f').elements) e.disabled = true;
    return msg('Prévia: é isto que o cliente vê ao abrir o link. Nada é enviado por aqui.', true);
  }
  const r = await fetch(`/api/b/${encodeURIComponent(token)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { $('#titulo').textContent = 'Link indisponível'; return msg(j.erro || 'Não foi possível abrir o link.'); }
  $('#titulo').textContent = j.projeto;
  const f = $('#f'); f.hidden = false;
  $('#cliente').textContent = `Cliente: ${j.cadastro.nome}`;
  for (const k of ['responsavel', 'whatsapp', 'email', 'cidade']) f.elements[k].value = j.cadastro[k] || '';
  if (j.cadastro.documentoPreenchido) f.elements.documento.placeholder = 'Já informado (deixe em branco para manter)';
  quem = montarQuem($('#quem'), j.opcoes);
  for (const [k, v] of Object.entries(j.briefing?.dados || {})) if (f.elements[k] && !['nivel', 'sede', 'departamento', 'programa'].includes(k)) f.elements[k].value = v;
  quem.definir(j.briefing?.dados);
  if (j.cadastro.aceito) f.elements.aceite.checked = true;
  editavel = j.editavel; lista(j.anexos || []);
  if (!j.editavel) { for (const e of f.elements) e.disabled = true; msg('Este projeto já está em produção. Para alterar algo, fale com a equipe.'); }
  else if (j.briefing) msg(`Último envio: versão ${j.briefing.versao}. Você pode ajustar e enviar de novo.`, true);
}
$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button'); b.disabled = true;
  const d = Object.fromEntries(new FormData(f));
  const cad = Object.fromEntries(['responsavel', 'whatsapp', 'email', 'documento', 'cidade'].map((k) => [k, d[k]]));
  const bri = { ...Object.fromEntries(['tema', 'publico', 'data', 'local', 'tom', 'cores', 'textos', 'referencias', 'observacoes'].map((k) => [k, d[k]])), ...quem?.valores() };
  try {
    const r = await fetch(`/api/b/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cadastro: cad, briefing: bri, aceite: f.elements.aceite.checked }) });
    const j = await r.json().catch(() => ({}));
    msg(r.ok ? j.mensagem : (j.erro || 'Não foi possível enviar.'), r.ok); scrollTo({ top: 0, behavior: 'smooth' });
  } catch { msg('Sem conexão. Tente novamente.'); }
  b.disabled = false;
});
carregar().catch(() => msg('Sem conexão. Tente novamente.'));
