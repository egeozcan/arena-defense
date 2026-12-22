import '@fontsource/lilita-one/latin-400.css';

/** Resolves once the lettering font can be drawn on a canvas, or cannot be had. */
export const letteringReady: Promise<unknown> =
  typeof document === 'undefined' || !document.fonts
    ? Promise.resolve()
    : document.fonts.load('400 64px "Lilita One"', 'POP!').catch(() => {});
export const LETTERING = "'Lilita One', 'Arial Rounded MT Bold', 'Arial Black', sans-serif";
