// Cadastro oficial usado no briefing, na tela Criar e no motor: quem é a sede, o departamento e a programação.
// Sedes: lista pública de noticias.adventistas.org (conferida em 2026-12-09); o radar avisa quando o portal mostrar uma nova.
// Sem dependências: também roda no portal do cliente. Não guarda nomes de pessoas.
export const NIVEIS = [['igreja', 'Igreja local'], ['associacao', 'Associação ou Missão'], ['uniao', 'União'], ['divisao', 'Divisão']];
const DSA = { id: 'dsa', sigla: 'DSA', nome: 'Divisão Sul-Americana', nivel: 'divisao', uniao: '' };
// [id, sigla, nome da União, "id|sigla|nome; ..." das Associações e Missões]
const BRASIL = [
  ['ucb', 'UCB', 'União Central Brasileira', 'apac|APaC|Associação Paulista Central; apl|APL|Associação Paulista Leste; apo|APO|Associação Paulista Oeste; apse|APSe|Associação Paulista Sudeste; apso|APSo|Associação Paulista Sudoeste; aps|APS|Associação Paulista Sul; apv|APV|Associação Paulista do Vale; ap|AP|Associação Paulistana; mpan|MPAN|Missão Paulista Norte'],
  ['ucob', 'UCOB', 'União Centro-Oeste Brasileira', 'abc|ABC|Associação Brasil Central; alm|ALM|Associação Leste Mato-Grossense; amt|AMT|Associação Mato-Grossense; aplac|APLAC|Associação Planalto Central; asm|ASM|Associação Sul-Mato-Grossense; misom|MISOM|Missão Oeste Mato-Grossense; mto|MTO|Missão do Tocantins'],
  ['ulb', 'ULB', 'União Leste Brasileira', 'ab|AB|Associação Bahia; abac|ABAC|Associação Bahia Central; abn|ABN|Associação Bahia Norte; abs|ABS|Associação Bahia Sul; mibes|MIBES|Missão Bahia Extremo Sul; mbso|MBSO|Missão Bahia Sudoeste; mse|MSE|Missão Sergipe'],
  ['uneb', 'UNEB', 'União Nordeste Brasileira', 'ace|ACE|Associação Cearense; ape|APE|Associação Pernambucana; apec|APEC|Associação Pernambucana Central; mne|MNE|Missão Nordeste; missao-rio-grande-do-norte-paraiba|MRNP|Missão Rio Grande do Norte - Paraíba; misal|MISAL|Missão Alagoas; mpi|MPI|Missão Piauiense'],
  ['unob', 'UNOB', 'União Noroeste Brasileira', 'aamar|AAMAR|Associação Amazonas Roraima; aceam|ACEAM|Associação Central Amazonas; anra|ANRA|Associação Norte de Rondônia e Acre; asur|ASUR|Associação Sul de Rondônia; mla|MLA|Missão Leste Amazonas'],
  ['unb', 'UNB', 'União Norte Brasileira', 'ama|AMA|Associação Maranhense; anpa|ANPA|Associação Norte do Pará; asuma|ASUMA|Associação Sul Maranhense; aspa|ASPA|Associação Sul do Pará; mnem|MNEM|Missão Nordeste Maranhense; mopa|MOPA|Missão Oeste do Pará; mpa|MPA|Missão Pará Amapá'],
  ['useb', 'USEB', 'União Sudeste Brasileira', 'aes|AES|Associação Espírito Santense; amc|AMC|Associação Mineira Central; aml|AML|Associação Mineira Leste; ams|AMS|Associação Mineira Sul; arc|ARC|Associação Rio Central; arf|ARF|Associação Rio Fluminense; ars|ARS|Associação Rio Sul; ases|ASES|Associação Sul Espírito Santense; mmn|MMN|Missão Mineira Norte; mmo|MMO|Missão Mineira Oeste'],
  ['usb', 'USB', 'União Sul-Brasileira', 'acp|ACP|Associação Central Paranaense; acrs|ACRS|Associação Central do Rio Grande do Sul; ansr|ANSR|Associação Norte Sul-Rio-Grandense; anrs|ANRS|Associação Norte do Rio Grande do Sul; anc|ANC|Associação Norte-Catarinense; anp|ANP|Associação Norte-Paranaense; aop|AOP|Associação Oeste Paranaense; asc|ASC|Associação Sul Catarinense; asp|ASP|Associação Sul-Paranaense; asr|ASR|Associação Sul-Rio-Grandense'],
];
export const SEDES = [DSA, ...BRASIL.flatMap(([id, sigla, nome, campos]) => [
  { id, sigla, nome, nivel: 'uniao', uniao: id },
  ...campos.split('; ').map((c) => { const [i, s, n] = c.split('|'); return { id: i, sigla: s, nome: n, nivel: 'associacao', uniao: id }; }),
])];

// Departamentos que pedem comunicação e as programações-chave de cada um (primeira versão: o dono confere e completa).
export const DEPARTAMENTOS = [
  ['geral', 'Igreja (geral)', ['Semana Santa', '10 Dias de Oração e Jejum', 'Batismo da Primavera', 'Semana de oração', 'Culto especial', 'Santa Ceia', 'Aniversário da igreja']],
  ['evangelismo', 'Evangelismo', ['Evangelismo de Semana Santa', 'Evangelismo público (série)', 'Evangelismo de colheita', 'Classe bíblica', 'Batismo']],
  ['ministerio-pessoal', 'Ministério Pessoal', ['Impacto Esperança', 'Pequenos Grupos', 'Duplas missionárias', 'Sábado do amigo']],
  ['ministerio-jovem', 'Ministério Jovem', ['Missão Calebe', 'Semana de Oração Jovem', 'Dia Mundial do Jovem Adventista', 'Congresso de jovens']],
  ['desbravadores', 'Desbravadores', ['Campori', 'Dia Mundial dos Desbravadores', 'Investidura']],
  ['aventureiros', 'Aventureiros', ['Aventuri', 'Dia Mundial dos Aventureiros', 'Investidura']],
  ['ministerio-da-mulher', 'Ministério da Mulher', ['Quebrando o Silêncio', 'Dia de Oração da Mulher', 'Congresso de mulheres']],
  ['ministerio-da-crianca', 'Ministério da Criança e do Adolescente', ['Semana de oração infantil', 'Evangelismo Kids', 'Semana do Adolescente']],
  ['ministerio-da-familia', 'Ministério da Família', ['Semana da Família', 'Encontro de casais', 'Adoração em família']],
  ['ministerio-do-homem', 'Ministério do Homem', ['Encontro Homens do Reino', 'Forja']],
  ['ministerio-de-publicacoes', 'Publicações', ['Impacto Esperança', 'Dias de Semeadura', 'Recolta']],
  ['secretaria', 'Secretaria', ['Dia do Secretário de Igreja']],
  ['possibilidades', 'Ministério das Possibilidades', ['Congresso de Surdos', 'Encontro MAP']],
  ['mordomia-crista', 'Mordomia Cristã', ['Semana de Mordomia']],
  ['escola-sabatina', 'Escola Sabatina', ['Décimo terceiro sábado', 'Sábado do amigo']],
  ['saude', 'Saúde', ['Feira de saúde', 'Curso como deixar de fumar']],
  ['asa', 'Ação Solidária Adventista', ['Mutirão de Natal', 'Campanha solidária']],
  ['ministerio-da-musica', 'Música', ['Encontro de músicos', 'Recital']],
  ['ministerio-pastoral', 'Associação Ministerial', ['Concílio', 'Encontro de anciãos']],
  ['educacao', 'Educação Adventista', ['Matrículas', 'Semana de oração escolar']],
  ['comunicacao', 'Comunicação', ['Encontro de comunicação']],
  ['liberdade-religiosa', 'Liberdade Religiosa', ['Festival de liberdade religiosa']],
].map(([id, nome, programas]) => ({ id, nome, programas }));

export const sedePorId = (id) => SEDES.find((s) => s.id === String(id || '')) || null;
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Reconhece a sede quando o texto é a sigla ou o nome dela (cadastro "APaC" ou "Associação Paulista Central"). */
export const acharSede = (texto) => { const t = semAcento(texto); return t ? SEDES.find((s) => semAcento(s.nome) === t || semAcento(s.sigla) === t) || null : null; };
export const departamentoPorId = (id) => DEPARTAMENTOS.find((d) => d.id === String(id || '')) || null;
export const opcoesIASD = () => ({ niveis: NIVEIS, sedes: SEDES, departamentos: DEPARTAMENTOS });

/** De quem é o pedido: a assinatura que acompanha a logo oficial e a linha de orientação para o motor. */
export function quemE({ nivel = '', sede = '', departamento = '', programa = '', igreja = '' } = {}) {
  const s = sedePorId(sede);
  const d = departamentoPorId(departamento);
  const tipo = NIVEIS.some(([k]) => k === nivel) ? nivel : s?.nivel || '';
  const assinatura = tipo === 'igreja' ? String(igreja).trim() : (tipo === 'divisao' ? DSA.nome : s?.nome || '');
  const orientacao = [d && d.id !== 'geral' && `Departamento: ${d.nome}`, programa && `Programação: ${String(programa).slice(0, 80)}`,
    tipo === 'igreja' && s && `Campo: ${s.nome}`].filter(Boolean).join('. ');
  return { nivel: tipo, sede: s, departamento: d, assinatura, orientacao };
}
