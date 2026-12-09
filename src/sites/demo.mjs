// Catálogo de DEMONSTRAÇÃO (dados fictícios) para o protótipo da vitrine. Nada aqui é campanha, evento ou arte oficial.
const SEGMENTOS = [
  ['Evangelismo', 205, ['Série de verdade', 'Semana de esperança', 'Colheita no bairro', 'Noite da família', 'Caminhos da Bíblia', 'Evangelismo em casa', 'Pequenos grupos', 'Cidade em oração', 'Vizinhos e amigos', 'Resposta de fé']],
  ['Jovens', 262, ['Sábado jovem', 'Noite de propósito', 'Acampamento', 'Missão no campus', 'Voz da geração', 'Rota 27', 'Encontro de líderes', 'Maratona de serviço', 'Fogueira', 'Retiro de verão']],
  ['Crianças', 38, ['Escola bíblica', 'Pequenos missionários', 'Dia da alegria', 'Histórias do céu', 'Clube de aventura', 'Festa da colheita', 'Cantinho da fé', 'Manhã criativa', 'Natal das crianças', 'Gincana da Bíblia']],
  ['Mulheres', 330, ['Dia da mulher', 'Café com propósito', 'Semana de oração', 'Rede de apoio', 'Manhã de graça', 'Encontro de mães', 'Voluntárias em ação', 'Palavra e arte', 'Jantar de gratidão', 'Retiro da alma']],
  ['Comunicação', 175, ['Kit redes sociais', 'Telão do culto', 'Cartaz do mês', 'Convite digital', 'Contagem regressiva', 'Cartão de decisão', 'Backdrop de palco', 'Wind banner', 'Story do sábado', 'Teaser de série']],
];
const PECAS = ['feed', 'story', 'WhatsApp', 'cartaz', 'telão', 'convite'];

export function blocosDemo() {
  return SEGMENTOS.map(([titulo, hue, nomes], b) => ({
    titulo,
    itens: nomes.map((nome, i) => ({
      titulo: nome,
      subtitulo: `Kit de exemplo · ${6 + ((b + i) % 7)} peças`,
      hue: (hue + i * 9) % 360,
      pecas: PECAS.slice(0, 3 + ((b + i) % 4)),
    })),
  }));
}
