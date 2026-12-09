import { useEffect, useRef, useState } from "react";
import { makeHasher } from "@/redactorium/lib/transformers";
import { previewOf, PREVIEW_ROWS } from "@/redactorium/lib/preview";

// The first rows as the treatments chosen above will leave them, updated as the choices change.
// A changed cell shows the new value with the original struck through beneath it.
export default function PreviewTable({ parsed, columnPlan, salt = "", extra = [] }) {
  const [preview, setPreview] = useState(null);
  const hasher = useRef({ salt: null, fn: null });
  useEffect(() => {
    let live = true;
    (async () => {
      if (hasher.current.salt !== salt || !hasher.current.fn) hasher.current = { salt, fn: await makeHasher(salt) };
      const next = await previewOf(parsed, columnPlan, { hasher: hasher.current.fn, extra });
      if (live) setPreview(next);
    })().catch(() => { if (live) setPreview(null); });
    return () => { live = false; };
  }, [parsed, columnPlan, salt, extra]);
  if (!preview || !preview.rows.length) return null;
  const doc = parsed.kind === "text" || parsed.kind === "docx-structured";
  return (
    <section className="red-preview" aria-labelledby="red-preview-title" data-testid="preview-table">
      <h3 id="red-preview-title" className="red-preview-title">{doc ? `Preview · first ${PREVIEW_ROWS} changes` : `Preview · first ${PREVIEW_ROWS} rows`}</h3>
      <div className="overflow-x-auto">
        <table className="editorial-table red-preview-table">
          <thead><tr>{preview.columns.map((c, i) => <th key={i} className="mono">{c}</th>)}</tr></thead>
          <tbody>
            {preview.rows.map((cells, r) => (
              <tr key={r}>
                {cells.map((cell, c) => (
                  <td key={c} className="mono">
                    <span className={cell.changed ? "red-preview-after" : undefined}>{cell.after}</span>
                    {cell.changed && <del className="red-preview-before"><span className="sr-only">was </span>{cell.before}</del>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
