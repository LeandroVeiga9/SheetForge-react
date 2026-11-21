/**
 * Paletas de cores (claro/escuro). Todas as telas consomem estes tokens
 * semânticos em vez de hex fixos — para ajustar o visual, mude apenas aqui.
 */
export interface Colors {
  /** Fundo principal das telas. */
  bg: string;
  /** Fundo de cards, stat boxes e blocos expandidos. */
  surface: string;
  /** Fundo de itens desabilitados/bloqueados. */
  surfaceAlt: string;
  /** Bordas sutis e divisores. */
  border: string;
  /** Bordas de inputs e controles. */
  borderStrong: string;
  /** Texto principal. */
  text: string;
  /** Texto secundário (corpo/valores). */
  textSecondary: string;
  /** Texto de apoio (legendas, placeholders). */
  textMuted: string;
  /** Texto desabilitado. */
  textDisabled: string;
  /** Fundo de botões primários / chips selecionados. */
  primary: string;
  /** Texto sobre fundos coloridos (primary, accent, danger, success). */
  onPrimary: string;
  /** Links e destaques interativos. */
  link: string;
  /** Fundo suave para opção selecionada (link). */
  linkSoft: string;
  /** Destaque roxo (level up, grupos de magia). */
  accent: string;
  /** Fundo suave para item selecionado (accent). */
  accentSoft: string;
  /** Erros e ações destrutivas. */
  danger: string;
  /** Sucesso. */
  success: string;
  /** Cor do fundo atrás de modais. */
  overlay: string;
}

export const lightColors: Colors = {
  bg: '#ffffff',
  surface: '#fafafa',
  surfaceAlt: '#f1f2f6',
  border: '#eeeeee',
  borderStrong: '#cccccc',
  text: '#2d3436',
  textSecondary: '#555555',
  textMuted: '#777777',
  textDisabled: '#bbbbbb',
  primary: '#2d3436',
  onPrimary: '#ffffff',
  link: '#2980b9',
  linkSoft: '#f1f6fb',
  accent: '#8e44ad',
  accentSoft: '#f3e9f8',
  danger: '#c0392b',
  success: '#27ae60',
  overlay: 'rgba(0,0,0,0.35)',
};

export const darkColors: Colors = {
  bg: '#121416',
  surface: '#1c1f22',
  surfaceAlt: '#2a2e32',
  border: '#2c3034',
  borderStrong: '#464c52',
  text: '#ecf0f1',
  textSecondary: '#c3c9ce',
  textMuted: '#8f989f',
  textDisabled: '#5b6369',
  primary: '#4a5a64',
  onPrimary: '#ffffff',
  link: '#5dade2',
  linkSoft: '#1a2833',
  accent: '#a569bd',
  accentSoft: '#2d1f36',
  danger: '#e74c3c',
  success: '#2ecc71',
  overlay: 'rgba(0,0,0,0.6)',
};
