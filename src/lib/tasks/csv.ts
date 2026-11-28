/** A spreadsheet treats text starting with these as a formula, so such cells get a leading apostrophe. */
const FORMULA = /^[=+\-@\t\r]/;

export function csvCell(value: string) {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** CSV with a byte order mark, so Excel reads non-English characters correctly. */
export const toCsv = (rows: string[][]) => "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
