import { useState } from "react";
import { bulkPlan, rescan } from "../lib/review";
import { fileNotice, isDocument } from "../lib/plan";
import FindingsTable from "./FindingsTable";
import TreatmentLegend from "./TreatmentLegend";
import PreviewTable from "./PreviewTable";

export function Scope({ parsed, changeSheet }) {
  const { meta, format } = parsed;
  const multi = meta.sheetNames?.length > 1;
  const amount = (n, label) => n.toLocaleString() + " " + label + (n === 1 ? "" : "s");
  const total = isDocument(parsed) ? amount(parsed.rows.length, format === "docx" ? "text segment" : "line") :
    amount(parsed.rows.length, "record") + " · " + amount(parsed.headers.length, "field");
  const note = fileNotice(parsed);
  const line = multi ? "Only “" + meta.sheetName + "” · Left out " + meta.sheetNames.filter(n => n !== meta.sheetName).join(", ") :
    format === "pdf" ? "Text only · Layout, images and attachments are left out. Hidden text can become visible." :
    format === "docx" ? (meta.cleaned?.unread?.length ? "Left unread and unchanged · " + meta.cleaned.unread.join(", ") : "Word text · Check embedded content separately.") :
    format === "xlsx" ? "Values only · " + meta.sheetName : "";
  return <>
    <p className="small">{total}{line && " · " + line}</p>
    {multi && changeSheet && <label className="sheet-choice">Sheet to keep
      <select value={meta.sheetName} onChange={e => changeSheet(e.target.value)}>
        {meta.sheetNames.map(name => <option key={name} value={name}>{name}{meta.hiddenSheets?.includes(name) && " (hidden)"}</option>)}
      </select><small>Switching sheets resets this file’s choices.</small>
    </label>}
    {note && <details className="format"><summary>Format details</summary><p className="small">{note}</p></details>}
  </>;
}

export default function DetectionView({ item, update, result, show, setShow, Help, advanced }) {
  const [draft, setDraft] = useState(item.phrases.join("\n"));
  const [report, setReport] = useState("");
  const [open, setOpen] = useState(item.phrases.length > 0);
  const find = input => {
    try {
      const scanned = rescan(item, input);
      setOpen(true);
      setDraft(scanned.phrases.join("\n"));
      update(scanned);
      setReport(scanned.phrases.length ? scanned.matches + (scanned.matches === 1 ? " match." : " matches.") + " Check the choices above. Existing matches can take precedence." : "Added phrases cleared.");
    } catch (e) { setReport(e.message); }
  };
  return <>
    <div className="guide">
      <TreatmentLegend Help={Help} />
      <div className="actions">
        <label className="toggle"><input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show originals</label>
        <select aria-label="Change all treatments" value="" onChange={e => update({ plan: bulkPlan(item, e.target.value), includeUnchanged: false })}>
          <option value="" disabled>Change all</option>
          <option value="suggest">Recommended</option>
          <option value="redact">Redact all</option>
          <option value="synthetic">Fake where possible</option>
          <option value="keep">Keep all</option>
        </select>
      </div>
    </div>
    {!show && <p className="small privacy">Original comparisons hidden. Kept and partially masked details still appear in the output.</p>}
    <FindingsTable item={item} result={result} update={update} show={show} />
    <details className="literal" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Also find in this file{item.phrases.length ? " (" + item.phrases.length + ")" : ""}</summary>
      <label>One name or phrase per line
        <textarea rows="3" autoComplete="off" spellCheck={false} value={draft} onChange={e => setDraft(e.target.value)} />
      </label>
      <p className="small">Plain text, any capitalization. This file only. A new search resets the added matches to Redact.</p>
      <div className="actions"><button className="alt" onClick={() => find(draft)}>Find and redact</button>
        <button className="link" onClick={() => find("")}>Clear phrases</button>
        <span role="status" className="small">{report}</span></div>
    </details>
    <PreviewTable parsed={item.parsed} result={result} add={value => find([...item.phrases, value].join("\n"))} />
    {advanced}
  </>;
}
