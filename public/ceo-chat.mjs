// Chat do CEO (usado no Criar e na área de Suporte). O CEO responde e, quando entende uma mudança,
// devolve as alterações do formulário; a pessoa confere e aplica com um clique (nada muda sozinho).
const NOMES = { tema: 'Tema', conteudo: 'Conteúdo', marca: 'Marca', publico: 'Público', direcao: 'Estilo', preset: 'Preset', pecas: 'Peças', data: 'Data', local: 'Local', whatsapp: 'WhatsApp', responsavel: 'Quem aprova', prazo: 'Prazo', grafica: 'Gráfica', refinamentos: 'Ajustes do kit' };
const PECAS = { feed: 'Feed', story: 'Story', whatsapp: 'WhatsApp', screen: 'Telão', 'telao-animado': 'Telão animado', teaser: 'Teaser 60 s', timer: 'Temporizador', invitation: 'Convite', prayer: 'Oração', decision: 'Decisão', backdrop: 'Backdrop', wind: 'Wind banner' };
const PROVEDOR = { ceo: 'CEO (Assessor Studio)', anthropic: 'Claude como CEO', gemini: 'Gemini como CEO', openai: 'GPT como CEO', local: 'modo local' };
const CHAVE = 'svp:ceo-chat';

function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids.filter((k) => k != null));
  return n;
}
const resumo = (alt) => Object.entries(alt).map(([k, v]) => `${NOMES[k] || k}: ${Array.isArray(v) ? (v.map((p) => PECAS[p] || p).join(', ') || 'nenhuma') : String(v).slice(0, 80)}`);

export function montarChat(raiz, { obterBriefing = () => ({}), aplicar, rotuloAplicar = 'Aplicar no kit' } = {}) {
  let msgs = [];
  try { msgs = JSON.parse(sessionStorage.getItem(CHAVE) || '[]').slice(-30); } catch { msgs = []; }
  const log = el('ol', { class: 'ceo-log', 'aria-live': 'polite', 'aria-label': 'Conversa com o CEO' });
  const caixa = el('textarea', { class: 'ctl', rows: '2', maxlength: '2000', placeholder: 'Ex.: inclua o temporizador e deixe o estilo mais minimalista', 'aria-label': 'Mensagem para o CEO' });
  const enviar = el('button', { type: 'button', class: 'btn btn-primary' }, 'Enviar');
  const status = el('span', { class: 'muted', role: 'status' });
  const sugestoes = el('div', { class: 'ceo-sug' }, ...['Inclua o telão animado e o temporizador', 'Kit completo', 'Deixe mais minimalista', 'O que falta para gerar?'].map((t) => {
    const b = el('button', { type: 'button', class: 'btn btn-secondary' }, t);
    b.onclick = () => { caixa.value = t; caixa.focus(); };
    return b;
  }));
  const salvar = () => { try { sessionStorage.setItem(CHAVE, JSON.stringify(msgs.slice(-30))); } catch { /* sem armazenamento */ } };

  function desenhar() {
    log.replaceChildren(...msgs.map((m, i) => {
      const li = el('li', { class: `ceo-msg ${m.de}` }, el('p', {}, m.texto));
      if (m.de === 'ceo' && m.provedor) li.append(el('small', { class: 'muted' }, PROVEDOR[m.provedor] || m.provedor));
      if (m.alteracoes && Object.keys(m.alteracoes).length) {
        const ul = el('ul', { class: 'ceo-alt' }, ...resumo(m.alteracoes).map((t) => el('li', {}, t)));
        const b = el('button', { type: 'button', class: 'btn btn-primary' }, m.aplicado ? '✓ Aplicado' : rotuloAplicar);
        if (m.aplicado) b.disabled = true;
        b.onclick = () => { aplicar?.(m.alteracoes); msgs[i].aplicado = true; salvar(); desenhar(); };
        li.append(ul, aplicar ? b : null);
      }
      return li;
    }));
    log.scrollTop = log.scrollHeight;
  }

  async function mandar() {
    const texto = caixa.value.trim();
    if (!texto || enviar.disabled) return;
    msgs.push({ de: 'voce', texto }); caixa.value = ''; desenhar(); salvar();
    enviar.disabled = true; status.textContent = 'O CEO está pensando…';
    try {
      const r = await fetch('/api/ceo/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mensagens: msgs.map(({ de, texto: t }) => ({ de, texto: t })), briefing: obterBriefing() }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || 'Falha no chat.');
      msgs.push({ de: 'ceo', texto: j.resposta + (j.aviso ? `\n(${j.aviso})` : ''), alteracoes: j.alteracoes || null, provedor: j.provedor });
      status.textContent = '';
    } catch (e) {
      status.textContent = e.message;
    } finally { enviar.disabled = false; desenhar(); salvar(); }
  }
  enviar.onclick = mandar;
  caixa.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); mandar(); } });
  const limpar = el('button', { type: 'button', class: 'btn btn-secondary' }, 'Nova conversa');
  limpar.onclick = () => { msgs = []; salvar(); desenhar(); };
  if (!msgs.length) msgs.push({ de: 'ceo', texto: 'Olá! Sou o CEO do SVP e coordeno o time. Me diga o que quer mudar ou acrescentar no kit (peças, textos, estilo, dados do evento) e eu preparo a alteração para você aplicar.' });
  raiz.replaceChildren(log, sugestoes, el('div', { class: 'ceo-envio' }, caixa, enviar), el('div', { class: 'ceo-rodape' }, status, limpar));
  desenhar();
}

export const CSS_CHAT = `
.ceo-log{list-style:none;margin:0;padding:0;display:grid;gap:10px;max-height:52vh;overflow:auto}
.ceo-msg{max-width:88%;padding:10px 14px;border-radius:14px;background:#f1f5f4;font-size:14px}
.ceo-msg p{margin:0;white-space:pre-wrap;color:#1f2937}
.ceo-msg.voce{justify-self:end;background:#0f766e}.ceo-msg.voce p{color:#fff}
.ceo-msg small{display:block;margin-top:4px;font-size:11px}
.ceo-alt{margin:8px 0;padding-left:18px;font-size:13px;color:#334155}
.ceo-sug{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.ceo-sug .btn{min-height:36px;font-size:13px}
.ceo-envio{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end}.ceo-envio .btn{min-height:44px}
.ceo-rodape{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px}.ceo-rodape .btn{min-height:36px;font-size:13px}
`;
