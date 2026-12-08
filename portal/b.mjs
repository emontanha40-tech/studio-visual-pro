// Página do cliente. Todo texto vindo do servidor entra por textContent/value (nunca como HTML).
const $ = (s) => document.querySelector(s);
const token = location.pathname.split('/').pop();
const msg = (t, ok = false) => { const m = $('#msg'); m.textContent = t; m.hidden = !t; m.classList.toggle('ok', ok); };
async function carregar() {
  const r = await fetch(`/api/b/${encodeURIComponent(token)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { $('#titulo').textContent = 'Link indisponível'; return msg(j.erro || 'Não foi possível abrir o link.'); }
  $('#titulo').textContent = j.projeto;
  const f = $('#f'); f.hidden = false;
  $('#cliente').textContent = `Cliente: ${j.cadastro.nome}`;
  for (const k of ['responsavel', 'whatsapp', 'email', 'cidade']) f.elements[k].value = j.cadastro[k] || '';
  if (j.cadastro.documentoPreenchido) f.elements.documento.placeholder = 'Já informado (deixe em branco para manter)';
  for (const [k, v] of Object.entries(j.briefing?.dados || {})) if (f.elements[k]) f.elements[k].value = v;
  if (j.cadastro.aceito) f.elements.aceite.checked = true;
  if (!j.editavel) { for (const e of f.elements) e.disabled = true; msg('Este projeto já está em produção. Para alterar algo, fale com a equipe.'); }
  else if (j.briefing) msg(`Último envio: versão ${j.briefing.versao}. Você pode ajustar e enviar de novo.`, true);
}
$('#f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button'); b.disabled = true;
  const d = Object.fromEntries(new FormData(f));
  const cad = Object.fromEntries(['responsavel', 'whatsapp', 'email', 'documento', 'cidade'].map((k) => [k, d[k]]));
  const bri = Object.fromEntries(['tema', 'publico', 'data', 'local', 'tom', 'cores', 'textos', 'referencias', 'observacoes'].map((k) => [k, d[k]]));
  try {
    const r = await fetch(`/api/b/${encodeURIComponent(token)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cadastro: cad, briefing: bri, aceite: f.elements.aceite.checked }) });
    const j = await r.json().catch(() => ({}));
    msg(r.ok ? j.mensagem : (j.erro || 'Não foi possível enviar.'), r.ok); scrollTo({ top: 0, behavior: 'smooth' });
  } catch { msg('Sem conexão. Tente novamente.'); }
  b.disabled = false;
});
carregar().catch(() => msg('Sem conexão. Tente novamente.'));
