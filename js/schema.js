/**
 * schema.js — L'elenco dei fogli e dei valori ammessi.
 * Deve restare allineato con SCHEMA in apps-script/Code.gs.
 */

export const SHEETS = ['Movimenti', 'Pianificate', 'Budget', 'Categorie', 'Conti', 'Saldi', 'Scenari', 'Obiettivi', 'Impostazioni', 'Regole'];

export const TIPI_MOVIMENTO = ['Spesa', 'Entrata'];
export const TIPI_CONTO = ['Liquidità', 'Risparmio'];

/** Frequenza → ogni quanti mesi si ripete. "Una tantum" = una sola volta. */
export const FREQUENZE = {
  'Una tantum': 0,
  'Mensile': 1,
  'Bimestrale': 2,
  'Trimestrale': 3,
  'Quadrimestrale': 4,
  'Semestrale': 6,
  'Annuale': 12,
};

/**
 * Palette categorie (8 colori, ordine fisso verificato per daltonismo).
 * Ogni colore chiaro ha il suo corrispondente per il tema scuro.
 */
export const PALETTE = [
  { light: '#257de0', dark: '#338ced' }, // blu
  { light: '#f47230', dark: '#e76624' }, // arancio
  { light: '#00b894', dark: '#00a888' }, // acqua
  { light: '#f2a600', dark: '#d28e05' }, // giallo
  { light: '#ee7fac', dark: '#e24d8b' }, // magenta
  { light: '#008a17', dark: '#0aac23' }, // verde
  { light: '#6a4ce2', dark: '#9887ef' }, // viola
  { light: '#ec4647', dark: '#eb6263' }, // rosso
];
