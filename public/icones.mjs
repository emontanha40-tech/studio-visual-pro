// Ícones próprios do SVP: traço único (1.5), grade 24, cantos redondos e UM detalhe dourado por ícone (a assinatura).
// Regra permanente (docs/REGRAS-DESIGN-SVP.md): nada de emoji, clip-art ou pacote genérico. Ícone novo entra aqui.
const A = (d) => `<g class="ac">${d}</g>`; // detalhe dourado
const ponto = (x, y, r = 1.6) => `<circle cx="${x}" cy="${y}" r="${r}" class="cheio"/>`;

export const ICONES = {
  criar: `<path d="M12 5v14M5 12h14"/>${A(ponto(19, 5))}`,
  pedidos: `<path d="M4 13.5 6.4 6a1.5 1.5 0 0 1 1.4-1h8.4a1.5 1.5 0 0 1 1.4 1L20 13.5V18a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18Z"/>${A('<path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"/>')}`,
  entregas: `<rect x="4" y="4" width="16" height="16" rx="5"/>${A('<path d="m8.5 12.3 2.4 2.4 4.8-5"/>')}`,
  cerebro: `<path d="M12 4.5 18.5 8v8L12 19.5 5.5 16V8Z"/><path d="M12 4.5v15M5.5 8 18.5 16M18.5 8 5.5 16" opacity=".45"/>${A(ponto(12, 12, 2.4))}`,
  chat: `<path d="M20 11.5c0 3.6-3.6 6.5-8 6.5-1 0-2-.15-2.9-.43L4.5 19.5l1.3-3.5C4.66 14.8 4 13.2 4 11.5 4 7.9 7.6 5 12 5s8 2.9 8 6.5Z"/>${A('<path d="M8.8 11.5h6.4"/>')}`,
  agentes: `<circle cx="9" cy="9" r="3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5"/>${A('<circle cx="17" cy="10" r="2.2"/><path d="M16.5 14.8c2.1.2 3.5 1.5 4 3.7"/>')}`,
  ias: `<circle cx="6" cy="7" r="2"/><circle cx="6" cy="17" r="2"/><path d="M8 7.8 13.8 11M8 16.2 13.8 13"/>${A('<circle cx="17" cy="12" r="3.2"/>')}`,
  lote: `<path d="m12 4 8 4-8 4-8-4Z"/><path d="m4 12 8 4 8-4"/>${A('<path d="m4 16 8 4 8-4"/>')}`,
  site: `<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 9.5h17"/>${A(`${ponto(6.5, 7.3, .9)}<path d="M7 14h6"/>`)}`,
  estilo: `<path d="M12 4c3 3.8 6 6.8 6 10a6 6 0 0 1-12 0c0-3.2 3-6.2 6-10Z"/>${A('<path d="M9 14.5a3 3 0 0 0 3 3"/>')}`,
  acervo: `<path d="M5 5v14M9 5v14"/><path d="m13 6 4-1 3 13.5-4 1Z"/>${A('<path d="M5 8.5h4"/>')}`,
  painel: `<path d="M4 7h16M4 12h16M4 17h16" opacity=".55"/>${A(`${ponto(9, 7, 2)}${ponto(15, 12, 2)}${ponto(8, 17, 2)}`)}`,
  menu: `<path d="M4 7h16M4 12h16"/>${A('<path d="M4 17h10"/>')}`,
  voz: `<rect x="9" y="4" width="6" height="10" rx="3"/><path d="M6 11.5a6 6 0 0 0 12 0"/>${A('<path d="M12 17.5V20"/>')}`,
  anexo: `<path d="m19 11-7.2 7.2a4.2 4.2 0 0 1-6-6L13 5a2.8 2.8 0 0 1 4 4l-7 7a1.4 1.4 0 0 1-2-2l6.4-6.4"/>${A(ponto(19, 5))}`,
  referencia: `<rect x="4" y="5" width="16" height="14" rx="3"/><path d="m4.5 17 4.8-4.8 3.4 3.4 2.4-2.4 4.4 4.4"/>${A(ponto(15.5, 9.2))}`,
  regra: `<path d="M7 4h7l4 4v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/>${A('<path d="M9 11.5h6M9 15h4"/>')}`,
  campanhas: `<rect x="4" y="6" width="11" height="14" rx="2.5"/><path d="M9 6V4.5h9.5A1.5 1.5 0 0 1 20 6v11h-5"/>${A('<path d="M7 15.5h5M7 12h5"/>')}`,
  baixar: `<path d="M12 4v11m-4-4 4 4 4-4"/>${A('<path d="M5 19.5h14"/>')}`,
  ver: `<circle cx="12" cy="12" r="8.5"/>${A('<path d="m10.3 8.8 5 3.2-5 3.2Z"/>')}`,
};

export function svgIcone(nome, tamanho = 22) {
  return `<svg class="ic" viewBox="0 0 24 24" width="${tamanho}" height="${tamanho}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONES[nome] || ''}</svg>`;
}

/** Preenche <i data-icone="nome"></i> das páginas. O conteúdo vem só deste arquivo, nunca do servidor ou do usuário. */
export function aplicarIcones(raiz = document) {
  for (const el of raiz.querySelectorAll('[data-icone]')) if (!el.firstChild) el.innerHTML = svgIcone(el.dataset.icone, Number(el.dataset.tamanho) || 20);
}
