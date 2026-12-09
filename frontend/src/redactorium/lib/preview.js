// The live preview on the review step (Ben, 2026-12-08: people had to apply and download to
// see what a treatment does). Runs the real treatments on the first rows, so what it shows is
// what the download will do; fakes and codes are drawn again when the file is processed.
import { applyTransformations } from "./transformers.js";

export const PREVIEW_ROWS = 5;
const SCAN_ROWS = 200; // a document's first changes may sit past its first lines
const CLIP = 240;

const clip = (v) => { const s = String(v ?? ""); return s.length > CLIP ? `${s.slice(0, CLIP)}…` : s; };

/**
 * Returns { columns: [header], rows: [[{ before, after, changed }]] }.
 * Tables show the columns that have a finding, first rows first. Documents show the first
 * lines or paragraphs a treatment changes.
 */
export async function previewOf(parsed, columnPlan, { hasher, extra = [], seed = "preview" } = {}) {
  const isDocument = parsed.kind === "text" || parsed.kind === "docx-structured";
  const slice = { ...parsed, rows: parsed.rows.slice(0, isDocument ? SCAN_ROWS : PREVIEW_ROWS) };
  const { headers, rows } = await applyTransformations(slice, columnPlan, { hasher, seed, extra });
  const indexes = [...new Set(columnPlan.map((p) => p.index))].filter((i) => Number.isInteger(i) && i >= 0).sort((a, b) => a - b);
  // The new names: a column name that held personal data shows as its numbered name.
  const columns = indexes.map((i) => headers[i] || `Column ${i + 1}`);
  let picked = rows.map((row, ri) => ({ row, ri }));
  if (isDocument) picked = picked.filter(({ row, ri }) => indexes.some((i) => row[i] !== slice.rows[ri][i])).slice(0, PREVIEW_ROWS);
  return {
    columns,
    rows: picked.map(({ row, ri }) => indexes.map((i) => {
      const before = slice.rows[ri][i];
      return { before: clip(before), after: clip(row[i]), changed: row[i] !== before };
    })),
  };
}
