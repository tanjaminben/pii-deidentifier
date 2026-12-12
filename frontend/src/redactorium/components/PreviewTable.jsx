import { useEffect, useRef, useState } from "react";
import { isDocument } from "../lib/plan";

function MarkedText({ original, edits }) {
  let start = 0;
  const parts = [];
  for (const edit of edits) {
    parts.push(original.slice(start, edit.start));
    parts.push(<mark key={edit.start} className={edit.text === "[REDACTED]" ? "redacted" : "outchange"}>{edit.text}</mark>);
    start = edit.end;
  }
  return <>{parts}{original.slice(start)}</>;
}

function DocumentReader({ parsed, result, add }) {
  const output = useRef(null);
  const [hint, setHint] = useState("");
  const mark = () => {
    const selection = window.getSelection();
    const value = selection?.toString().trim();
    if (!value || !output.current.contains(selection.anchorNode) || !output.current.contains(selection.focusNode) ||
        /[\n\r]/.test(value) || selection.getRangeAt(0).cloneContents().querySelector("mark") ||
        selection.anchorNode?.parentElement?.closest("mark")) {
      setHint("Select unchanged text on one line, then choose Redact selection.");
      return;
    }
    add(value);
    selection.removeAllRanges();
    setHint("Check the matching text below and in the list.");
  };
  return <section className="reader">
    <div className="doc-actions"><h3>Read the output</h3>
      {add && <button className="link" onMouseDown={e => e.preventDefault()} onClick={mark}>Redact selection</button>}
    </div>
    <p className="small">Check names, locations and other identifying details. {add && "Select text here or enter a phrase above to change every matching occurrence."}</p>
    {hint && <p role="status">{hint}</p>}
    <div className="paper" data-testid="preview-table" tabIndex={0} aria-label="Full document text" role="region" ref={output}>
      {result.rows.map((r,i) => <p key={i}>{result.edits[i].length ?
        <MarkedText original={String(parsed.rows[i][0])} edits={result.edits[i]} /> : (r[0] || <br />)}</p>)}
    </div>
  </section>;
}

export default function PreviewTable({ parsed, result, add }) {
  const [page, setPage] = useState(0);
  const container = useRef(null);
  const [scrollable, setScrollable] = useState(false);
  useEffect(() => {
    const region = container.current;
    if (!region) return;
    const measure = () => setScrollable(region.scrollWidth > region.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    for (const field of region.children) observer.observe(field);
    measure();
    return () => observer.disconnect();
  }, [result, page]);
  if (!result) return <p role="status" className="small waiting">Updating the preview…</p>;
  if (isDocument(parsed)) return <DocumentReader parsed={parsed} result={result} add={add} />;
  const row = result.rows[page];
  if (!row) return <p className="small">No data rows.</p>;
  function move(step) {
    setPage(page + step);
    container.current.scrollLeft = 0;
  }
  return <section className="reader" data-testid="preview-table">
    <div className="record-head spread">
      <div><h3>Output by record</h3>{scrollable && <p className="small scroll-tip">Scroll across for all {row.length} fields.</p>}</div>
      <div className="pager">
        <button aria-label="Previous record" disabled={!page} onClick={() => move(-1)}>←</button>
        <span aria-live="polite">Record {page + 1} of {result.rows.length.toLocaleString()}</span>
        <button aria-label="Next record" disabled={page === result.rows.length - 1} onClick={() => move(1)}>→</button>
      </div>
    </div>
    <div className="record" aria-label="Output fields" role="region" tabIndex={0} ref={container}>
      {row.map((v,i) => <div className="rec" key={i}>
        <span className={"caption" + (parsed.headers[i] !== result.headers[i] ? " outchange" : "")}>{result.headers[i] || "Column " + (i + 1)}</span>
        <span className="code">{parsed.rows[page][i] === v ? String(v) :
          <mark className={v === "[REDACTED]" ? "redacted" : "outchange"}>{String(v)}</mark>}</span>
      </div>)}
    </div>
  </section>;
}
