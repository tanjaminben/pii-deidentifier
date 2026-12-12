import { useRef, useState } from "react";
import { SAMPLES, sampleFile } from "../lib/samples";
import TreatmentLegend from "./TreatmentLegend";
import CustomRulesPanel from "./CustomRulesPanel";

const ACCEPT = ".csv,.xlsx,.xls,.pdf,.docx,.txt,.md,.log";

export default function FileDropZone({ read, batch, setBatch, onRulesChange, Help, busy, adding = false }) {
  const input = useRef(null);
  const folder = useRef(null);
  const [drag, setDrag] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [paste, setPaste] = useState("");
  const choose = e => {
    const list = Array.from(e.target.files);
    e.target.value = "";
    if (list.length) read(list, false);
  };
  const inputs = <>
    <input hidden ref={input} type="file" accept={ACCEPT} multiple={batch} data-testid="file-input" onChange={choose} />
    <input hidden ref={folder} type="file" webkitdirectory="" multiple data-testid="folder-input" onChange={choose} />
  </>;
  if (adding) return <div className="actions">{inputs}
    <button className="link" onClick={() => input.current.click()}>Add files</button>
    <button className="link" onClick={() => folder.current.click()}>Add folder</button>
  </div>;
  return <div className="panel full">
    <div className="choice"><section>
      {inputs}
      <div className={"upload" + (drag ? " drag" : "")} data-testid="dropzone"
        onDragOver={e => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => { e.preventDefault(); setDrag(false); if (!busy) read(Array.from(e.dataTransfer.files), false); }}>
        <div className="mode" role="group" aria-label="File mode">
          <button data-testid="mode-single-btn" aria-pressed={!batch} onClick={() => setBatch(false)}>Single file</button>
          <button data-testid="mode-batch-btn" aria-pressed={batch} onClick={() => setBatch(true)}>Batch</button>
        </div>
        <h2>{batch ? "Drop files here" : "Drop a file here"}</h2>
        <p className="small">CSV, Excel, Word, PDF, text, Markdown or log</p>
        <button type="button" data-testid="choose-file-btn" className="btn" onClick={() => input.current.click()}>{batch ? "Choose files" : "Choose a file"}</button>
        <div className="extras">
          {batch && <button className="link" onClick={() => folder.current.click()}>Choose folder</button>}
          <button className="link" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>Paste text</button>
          {Help && <Help section="SupportedFiles">File limits</Help>}
        </div>
        {pasting && <div className="paste">
          <label>Text to review<textarea rows="5" autoComplete="off" spellCheck={false} value={paste} onChange={e => setPaste(e.target.value)} /></label>
          <button className="alt" disabled={!paste.trim()} onClick={() => read([new File([paste], "pasted-text.txt", { type: "text/plain" })], false)}>Review text</button>
        </div>}
      </div>
      <h3 className="samples-title">Try a sample</h3>
      <div className="samples">
        {SAMPLES.map((s,i) => <button key={s.id} className="sample" data-testid={i ? "sample-" + s.id : "use-sample-btn"}
          onClick={() => read([sampleFile(s.id)], true)}>{s.label}<span className="caption">{s.file.split(".").pop()}</span></button>)}
      </div>
    </section><TreatmentLegend Help={Help} examples /></div>
    <details className="advanced"><summary>Custom rules</summary>
      <CustomRulesPanel onRulesChange={onRulesChange} />
      {Help && <Help section="SavedRules">How saved rules work</Help>}
    </details>
  </div>;
}
