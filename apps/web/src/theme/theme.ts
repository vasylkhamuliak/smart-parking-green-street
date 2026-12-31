export const themes = ['light', 'dark'] as const;
export type Theme = (typeof themes)[number];
export const THEME_COOKIE = 'spgs-theme';

/** The `--surface` token of each theme. The browser bar needs a value outside CSS, and a unit test compares them. */
export const surfaces: Record<Theme, string> = { light: '#ffffff', dark: '#10141b' };

/** The stored choice. Without one the page follows the system setting. */
export const pickTheme = (cookie: string | undefined): Theme | undefined => themes.find((theme) => theme === cookie);

/** One color per system setting. A stored choice puts the same color in both. */
export const barColors = (chosen: Theme | undefined) =>
  themes.map((theme) => ({ media: `(prefers-color-scheme: ${theme})`, color: surfaces[chosen ?? theme] }));
