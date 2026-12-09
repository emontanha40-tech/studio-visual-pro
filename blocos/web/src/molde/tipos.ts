export type Variante = 'vitrine' | 'cinematico' | 'luz' | 'impacto';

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
  programacao: { quando: string; titulo: string; detalhe?: string }[];
  perguntas: { p: string; r: string }[];
};
