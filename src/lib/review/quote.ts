/** Browsers send form text with Windows line endings; saved notes use plain ones. */
export const plainNewlines = (text: string) => text.replace(/\r\n?/g, "\n");

/**
 * Where a quote sits in the notes, as JavaScript string positions, for highlighting.
 * The database counts characters (an emoji is one), JavaScript counts code units (an emoji
 * can be two), so the saved position is converted first. Falls back to the first match.
 */
export function findQuote(notes: string, quote: string | null, savedStart: number | null) {
  if (!quote) return null;
  let start = -1;
  if (savedStart !== null) {
    const converted = Array.from(notes).slice(0, savedStart).join("").length;
    if (notes.startsWith(quote, converted)) start = converted;
  }
  if (start < 0) start = notes.indexOf(quote);
  return start < 0 ? null : { start, end: start + quote.length };
}
