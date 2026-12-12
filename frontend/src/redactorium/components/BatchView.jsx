import { useState } from "react";
import { included, neutral } from "../lib/review";
import { isDocument } from "../lib/plan";
import { saveBlob } from "../lib/download";
import { TID } from "../constants/testIds";
import FileDropZone from "./FileDropZone";
import PreviewTable from "./PreviewTable";

export function BatchFiles({ items, results, active, select, update, remove, read, delivery }) {
  return <section className="files">
    <div className="spread">
      <h3>{delivery ? "Recipient ZIP" : "Review each file"}</h3>
      {!delivery && <FileDropZone batch adding read={read} />}
    </div>
    <ul>{items.map((item,i) => {
      const r = results?.[i];
      const name = delivery?.exports[i]?.fileName || neutral(i);
      return <li key={item.id} className={active === i ? "current" : ""}>
        <button className="link" aria-current={active === i ? "true" : undefined} disabled={!item.parsed}
          onClick={() => select(i)}>{item.file.name}</button>
        <div className="small">{item.error ? "Excluded · " + item.error : !r ? "Checking file…" :
          (included(item,r) ? "Included · " + name : "Excluded") + (r.changed ? " · " + r.count + (r.count === 1 ? " change" : " changes") : " · No values changed")}
          {delivery?.exports[i]?.output?.warning && <p>{delivery.exports[i].output.warning}</p>}
        </div>
        {!delivery && r && !r.changed && <label className="toggle">
          <input type="checkbox" checked={item.includeUnchanged} onChange={e => update({ includeUnchanged: e.target.checked }, i)} />
          Include without value changes
        </label>}
        {!delivery && <button className="link" aria-label={"Remove " + item.file.name} onClick={() => remove(i)}>Remove</button>}
      </li>;
    })}</ul>
    <p className="small">Only included files go to the recipient. Check each output, especially files without changes.</p>
  </section>;
}

function CopyButton({ text, children }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try { await navigator.clipboard.writeText(text); setMessage("Copied"); }
    catch { setMessage("Clipboard unavailable. Select the text to copy it."); }
  }
  return <div className="copy"><button className="link" onClick={copy}>{children}</button>
    {message && <span role="status" className="small">{message}</span>}</div>;
}

export function Inspect({ item, result, file, show }) {
  const { parsed } = item;
  const { first, retained, count, reused } = result;
  const doc = isDocument(parsed);
  const phrase = count === 1 ? " change" : " changes";
  const summary = [
    count + phrase + " in " + parsed.format.toUpperCase() + ".",
    parsed.meta.sheetNames?.length > 1 ? "One sheet included. " + (parsed.meta.sheetNames.length - 1) + " left out." : "",
    parsed.format === "pdf" ? "Text only." : "",
    doc ? "Check names and surrounding text." : retained.length === 1 ? "One field has unchanged values." : retained.length + " fields have unchanged values.",
    "Review before sharing. Detection can miss personal information.",
  ].filter(Boolean).join(" ");
  return <>
    {first && <div className="difference">
      <div className="caption">First change · {first.row == null ? "Heading" : doc ?
        (parsed.format === "docx" ? "Segment " : "Line ") + (first.row + 1) : result.headers[first.column] + " · Record " + (first.row + 1)}</div>
      <div className="pair">
        {show && <><span className="old"><span className="val code">{String(first.before)}</span></span><span aria-hidden="true">→</span></>}
        <span className="code outchange">{String(first.after)}</span>
      </div>
    </div>}
    <div className="advisory">
      <strong>{count ? count + phrase : "No values changed"}</strong>
      {doc ? " · Names and details in the surrounding text may still identify someone." :
        retained.length ? " · Fields with unchanged values include " + retained.join(", ") + "." : " · Check combinations of fields that could identify someone."}
      {result.stats.some(s => s.transform === "generalize") && <p>Masked values retain some original details.</p>}
      {reused.length > 0 && <p>Some fictional values repeat for different inputs. Check the record before using them to group rows.</p>}
      {file.output?.warning && <p>{file.output.warning}</p>}
    </div>
    <PreviewTable parsed={parsed} result={result} />
    <div className="copy-row">
      {file.output && <CopyButton text={file.output.text}>{doc ? "Copy output text" : "Copy output as CSV"}</CopyButton>}
      <CopyButton text={summary}>Copy summary</CopyButton>
      <details><summary>Review summary</summary><p>{summary}</p></details>
    </div>
  </>;
}

export default function Downloads({ batch, delivery, Help }) {
  const first = delivery.exports[0];
  const output = batch ? delivery.bundle : first.output?.blob;
  const filename = batch ? "recipient.zip" : first.fileName;
  const record = batch ? "review-records.zip" : first.recordName;
  const saveRecord = () => saveBlob(batch ? delivery.records : new Blob([first.record], { type: "application/json" }), record);
  return <div className="delivery">
    <section className="deliver">
      <div className="caption">For the recipient</div><h3>{output ? filename : "No file included"}</h3>
      <p>{output ? "Check the output before sharing. A person may still be identifiable." : "No values changed. Edit your choices to include a file."}</p>
      {output && <button className="btn" data-testid={batch ? TID.downloadZipBtn : TID.downloadCleanBtn}
        onClick={() => saveBlob(output, filename)}>{batch ? "Download files (ZIP)" : "Download file"}</button>}
    </section>
    <section className="deliver inside">
      <div className="caption">For your records</div><h3>{record}</h3>
      <p>Keep this separate. File names, saved rule names, headers and sheet names can identify people. {Help && <Help section="RunRecord">What’s recorded</Help>}</p>
      <button className="alt" onClick={saveRecord} data-testid={TID.downloadJsonLogBtn}>{batch ? "Download records (ZIP)" : "Download record (JSON)"}</button>
    </section>
  </div>;
}
