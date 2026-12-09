export type Variante = 'catalogo' | 'vitrine' | 'cinematico' | 'luz' | 'impacto';

export type Conteudo = {
  igreja: string;
  tema: string;
  subtitulo?: string;
  texto?: string;
  versiculo?: string;
  data?: string;
  horario?: string;
  local?: string;
  endereco?: string;
  whatsapp?: string;
  imagem?: string;
  /** cor da marca e variações já ajustadas para contraste (o servidor calcula) */
  cor: string;
  corTexto: string;
  corNoEscuro: string;
  corNoClaro: string;
  /** catálogo (vitrine): fileiras de capas; o título já vem escrito na própria arte */
  blocos?: { titulo: string; itens: { titulo: string; imagem?: string; hue?: number }[] }[];
  /** destaques do topo, deslizáveis: fundo em tela cheia + arte principal nítida */
  destaques?: { titulo: string; etiqueta: string; descricao: string; fundo: string; fundoVertical?: string; cobreVertical?: boolean; focoMobile?: string; capa: string; claro?: boolean; lado?: 'direita'; tituloNaArte?: boolean }[];
  programacao: { quando: string; titulo: string; detalhe?: string }[];
  perguntas: { p: string; r: string }[];
};
