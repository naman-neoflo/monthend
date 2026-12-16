/** A design token carries a value per colour scheme. */
export interface ModeToken {
  light: string;
  dark: string;
}

/**
 * An `sx` colour callback for a token, so a value taken from
 * `@neofloai/atoms/tokens` follows the theme's scheme.
 */
export function modeColor(token: ModeToken) {
  return (theme: { palette: { mode: string } }) => (theme.palette.mode === 'dark' ? token.dark : token.light);
}
