// Project the reviewed cells from the exact transformation used for export.
export const PREVIEW_ROWS = 5;
const SCAN_ROWS = 200; // a document's first changes may sit past its first lines
const CLIP = 240;

const clip = (v) => { const s = String(v ?? ""); return s.length > CLIP ? `${s.slice(0, CLIP)}…` : s; };

/**
 * Returns { columns: [header], rows: [[{ before, after, changed }]] }.
 * Tables show the columns that have a finding, first rows first. Documents show the first
 * lines or paragraphs a treatment changes.
 */
export function previewOf(parsed, columnPlan, { headers, rows }) {
  const isDocument = parsed.kind === "text" || parsed.kind === "docx-structured";
  const indexes = [...new Set(columnPlan.map((p) => p.index))].filter((i) => Number.isInteger(i) && i >= 0).sort((a, b) => a - b);
  // The new names: a column name that held personal data shows as its numbered name.
  const columns = indexes.map((i) => headers[i] || `Column ${i + 1}`);
  let picked = rows.slice(0, isDocument ? SCAN_ROWS : PREVIEW_ROWS).map((row, ri) => ({ row, ri }));
  if (isDocument) picked = picked.filter(({ row, ri }) => indexes.some((i) => row[i] !== parsed.rows[ri][i])).slice(0, PREVIEW_ROWS);
  return {
    columns,
    rows: picked.map(({ row, ri }) => indexes.map((i) => {
      const before = parsed.rows[ri][i];
      return { before: clip(before), after: clip(row[i]), changed: row[i] !== before };
    })),
  };
}
