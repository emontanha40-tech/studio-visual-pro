// Campanhas e frentes missionárias padrão no Brasil, por departamento. Datas "confirmada" estão no dossiê (fonte oficial);
// as demais saem marcadas como "a confirmar". Versículos e cenas são proposta do SVP, não a arte oficial da Divisão.
export const CAMPANHAS = [
  { id: 'semana-santa', agenda: /^semana santa/, iso: ['2027-03-20', '2027-03-27'], nome: 'Semana Santa 2027', departamento: 'evangelismo', programa: 'Evangelismo de Semana Santa', antes: 'Jesus faz', titulo: 'TUDO NOVO', data: '20 a 27 de março', confirmada: true,
    versiculo: '"Eis que faço novas todas as coisas." Apocalipse 21:5', cor: '#E9A23B',
    cena: 'amanhecer dourado rompendo nuvens, túmulo de pedra aberto com luz, Jesus de costas em manto claro caminhando, três cruzes distantes, oliveira' },
  { id: 'dez-dias', agenda: /^10 dias/, iso: ['2027-02-18', '2027-02-27'], nome: '10 Dias de Clamor 2027', departamento: 'geral', programa: '10 Dias de Oração e Jejum', antes: '10 dias de', titulo: 'CLAMOR', data: '18 a 27 de fevereiro', confirmada: true,
    versiculo: '"Clama a mim, e responder-te-ei." Jeremias 33:3', cor: '#8F7BE8',
    cena: 'pessoa ajoelhada em oração vista de costas num monte ao anoitecer, céu azul profundo com estrelas, um feixe de luz do alto' },
  { id: 'onevoice27', agenda: /one ?voice/, iso: ['2027-01-01', '2027-12-31'], nome: 'OneVoice27', departamento: 'comunicacao', programa: 'OneVoice27', antes: 'One Voice', titulo: '27', data: '2027 (datas conforme a agenda da sede)', confirmada: false,
    versiculo: '"Ide, portanto, fazei discípulos de todas as nações." Mateus 28:19', cor: '#C42BD1',
    cena: 'globo de pontos de luz violeta e azul sobre fundo escuro, sensação de conexão mundial' },
  { id: 'calebe', agenda: /missao calebe/, iso: ['2027-01-01', '2027-01-31'], nome: 'Missão Calebe 2027', departamento: 'ministerio-jovem', programa: 'Missão Calebe', antes: 'Missão', titulo: 'CALEBE', data: 'Janeiro de 2027', confirmada: true,
    versiculo: '"Eis-me aqui, envia-me a mim." Isaías 6:8', cor: '#F26B3A',
    cena: 'grupo de jovens voluntários de costas com mochilas caminhando por uma estrada em direção a uma cidade ao nascer do sol, energia e esperança' },
  { id: 'quebrando-silencio', agenda: /quebrando o silencio/, iso: ['2027-08-28', '2027-08-28'], nome: 'Quebrando o Silêncio 2027', departamento: 'ministerio-da-mulher', programa: 'Quebrando o Silêncio', antes: 'Quebrando o', titulo: 'SILÊNCIO', data: '28 de agosto', confirmada: true,
    versiculo: '"Abre a boca a favor do mudo." Provérbios 31:8', cor: '#B65CC9',
    cena: 'composição sóbria: silhueta serena de uma mulher junto a uma janela com luz suave entrando, tons violeta, sem violência, sem agressão, sem ferimentos' },
  { id: 'impacto-esperanca', agenda: /impacto esperanca/, iso: ['2027-09-11', '2027-09-11'], nome: 'Impacto Esperança 2027', departamento: 'ministerio-pessoal', programa: 'Impacto Esperança', antes: 'Impacto', titulo: 'ESPERANÇA', data: '11 de setembro', confirmada: true,
    versiculo: '"O Deus da esperança vos encha de gozo e paz." Romanos 15:13', cor: '#2FA97C',
    cena: 'mãos entregando um livro sem título a outra pessoa numa rua arborizada, luz quente da manhã, rostos fora do quadro' },
  { id: 'primavera', agenda: /primavera/, iso: ['2027-09-01', '2027-09-30'], nome: 'Batismo da Primavera 2027', departamento: 'evangelismo', programa: 'Batismo', antes: 'Batismo da', titulo: 'PRIMAVERA', data: 'Setembro de 2027', confirmada: false,
    versiculo: '"Se alguém está em Cristo, nova criatura é." 2 Coríntios 5:17', cor: '#3AA7D8',
    cena: 'águas tranquilas de um rio com ondas de luz, flores de ipê da primavera, silhueta de uma pessoa de costas entrando na água' },
  { id: 'mutirao-natal', agenda: /mutirao de natal/, iso: ['2027-11-01', '2027-12-31'], nome: 'Mutirão de Natal 2027', departamento: 'asa', programa: 'Mutirão de Natal', antes: 'Mutirão de', titulo: 'NATAL', data: 'Dezembro de 2027', confirmada: false,
    versiculo: '"Mais bem-aventurado é dar que receber." Atos 20:35', cor: '#D9534F',
    cena: 'mãos segurando uma cesta de alimentos, luzes quentes desfocadas de Natal ao fundo, noite acolhedora, rostos fora do quadro' },
];
export const campanhaPorId = (id) => CAMPANHAS.find((c) => c.id === String(id)) || null;
export const ESTILOS = [['epico', 'Épico'], ['editorial', 'Editorial'], ['impacto', 'Impacto']];
// [largura, altura, nome na tela]
export const FORMATOS = { feed: [1080, 1350, 'Feed'], story: [1080, 1920, 'Story'], cartaz: [1240, 1754, 'Cartaz com onde e quando'], telao: [1920, 1080, 'Telão'], backdrop: [2400, 1200, 'Backdrop'] };
