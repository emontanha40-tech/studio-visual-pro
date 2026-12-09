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
  /** só no protótipo do catálogo: dados fictícios gerados no servidor */
  blocos?: { titulo: string; itens: { titulo: string; subtitulo: string; hue: number; pecas: string[]; imagem?: string }[] }[];
  /** destaques do topo (material real da base) */
  destaques?: { titulo: string; chamada: string; subtitulo: string; bloco: string; oficial: boolean; lado?: 'direita'; selo: string; fundo: string; imagem: string; pecas: string[] }[];
  programacao: { quando: string; titulo: string; detalhe?: string }[];
  perguntas: { p: string; r: string }[];
};
