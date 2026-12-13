// "De quem é": o mesmo filtro no briefing do cliente e na tela Criar. Quatro toques, sem digitar o nome da sede.
const limpo = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const campo = (rotulo, controle, classe) => el('label', { className: classe }, rotulo, controle);

/** Monta os campos nivel, sede, departamento e programa dentro de `alvo`. */
export function montarQuem(alvo, { niveis, sedes, departamentos }, { classeCampo = '', classeControle = '', aoMudar = () => {} } = {}) {
  const novo = (tag, nome, extra = {}) => el(tag, { name: nome, className: classeControle, ...extra });
  const opcao = (v, t) => el('option', { value: v, textContent: t });
  const nivel = novo('select', 'nivel'), busca = novo('input', 'busca', { type: 'search', placeholder: 'sigla ou nome', autocomplete: 'off' });
  const sede = novo('select', 'sede'), departamento = novo('select', 'departamento'), programa = novo('input', 'programa', { maxLength: 80, placeholder: 'escolha ou escreva' });
  const lista = el('datalist', { id: `programas-${Math.random().toString(36).slice(2, 7)}` });
  programa.setAttribute('list', lista.id);
  nivel.append(opcao('', 'Selecione'), ...niveis.map(([v, t]) => opcao(v, t)));
  departamento.append(opcao('', 'Selecione'), ...departamentos.map((d) => opcao(d.id, d.nome)));
  const cBusca = campo('Buscar', busca, classeCampo), rotuloSede = el('span'), cSede = el('label', { className: classeCampo }, rotuloSede, sede);

  function sedesDoNivel() {
    const tipo = nivel.value === 'uniao' ? 'uniao' : 'associacao';
    const mostrar = ['igreja', 'associacao', 'uniao'].includes(nivel.value);
    cBusca.hidden = cSede.hidden = !mostrar;
    rotuloSede.textContent = tipo === 'uniao' ? 'União' : nivel.value === 'igreja' ? 'Associação ou Missão da igreja' : 'Associação ou Missão';
    const termo = limpo(busca.value).trim(), antes = sede.value;
    const achadas = sedes.filter((s) => s.nivel === tipo && (!termo || limpo(`${s.sigla} ${s.nome}`).includes(termo)));
    const grupos = tipo === 'uniao' ? [['', achadas]] : sedes.filter((s) => s.nivel === 'uniao').map((u) => [u.sigla, achadas.filter((s) => s.uniao === u.id)]).filter(([, v]) => v.length);
    sede.replaceChildren(opcao('', achadas.length ? 'Selecione' : 'Nada encontrado'), ...grupos.flatMap(([g, v]) => {
      const os = v.map((s) => opcao(s.id, `${s.sigla} · ${s.nome}`));
      return g ? [el('optgroup', { label: g }, ...os)] : os;
    }));
    const exata = achadas.find((s) => limpo(s.sigla) === termo) || (termo && achadas.length === 1 ? achadas[0] : null);
    sede.value = !mostrar ? '' : exata ? exata.id : achadas.some((s) => s.id === antes) ? antes : '';
  }
  const programas = () => lista.replaceChildren(...(departamentos.find((d) => d.id === departamento.value)?.programas || []).map((p) => opcao(p, p)));

  nivel.addEventListener('change', () => { busca.value = ''; sedesDoNivel(); aoMudar(); });
  busca.addEventListener('input', () => { sedesDoNivel(); aoMudar(); });
  sede.addEventListener('change', aoMudar);
  departamento.addEventListener('change', () => { programas(); aoMudar(); });
  programa.addEventListener('input', aoMudar);
  alvo.replaceChildren(campo('Quem está pedindo', nivel, classeCampo), cBusca, cSede, campo('Departamento', departamento, classeCampo), campo('Programação', programa, classeCampo), lista);
  sedesDoNivel();

  return {
    valores: () => ({ nivel: nivel.value, sede: sede.value, departamento: departamento.value, programa: programa.value.trim() }),
    definir(v = {}) {
      nivel.value = v.nivel || ''; busca.value = ''; sedesDoNivel(); sede.value = v.sede || '';
      departamento.value = v.departamento || ''; programas(); programa.value = v.programa || ''; aoMudar();
    },
  };
}
