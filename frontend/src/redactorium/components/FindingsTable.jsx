import { Fragment, useState } from "react";
import { isDocument } from "../lib/plan";
import { treatments } from "../lib/review";
import { infoFor, levelFor, confidenceWord } from "../lib/fakeInfo";
import { TID } from "../constants/testIds";

const retained = {
  dob: "Keeps year", postal_us: "Keeps first 3 digits", postal_uk: "Keeps outward code",
  ssn: "Keeps last 4 digits", nhs: "Keeps last 4 digits", email: "Keeps domain",
  credit_card: "Keeps first 6 and last 4 digits", iban: "Keeps first and last 4",
  person_name: "Keeps initials", company: "Keeps suffix", job_title: "Keeps rank if found",
  address_street: "Keeps street type", place_us: "Keeps state", ipv4: "Keeps /16 network",
  ipv6: "Keeps /32 network", phone: "Hides last 7 digits", uk_nino: "Keeps first 2 letters",
  geo_coord: "Rounds to 1 decimal",
};

function Reason({ row, mode, example }) {
  const top = row.top;
  const level = mode === "synthetic" && levelFor(top?.detectorId);
  const info = infoFor(top?.detectorId);
  return <div className="openrow">
    {row.sensitive && <p>This heading may describe sensitive information. Check who needs these values.</p>}
    {top ? <>
      <p><strong>{top.name} · {confidenceWord(top.confidence)} confidence</strong> in the match. {top.headerHit && !top.hits ?
        "Only the heading matched. Check the values before deciding." : top.citation}</p>
      {info && <p>Possible misses or mistakes · {info.misses}</p>}
      {level && <p><strong>{level.label}</strong> · {info.fake} {level.what}</p>}
    </> : <p>No pattern matched. You can still change this field.</p>}
    {row.mode === "text" && example && <p>First example in {row.header === "line" ? "line" : "row"} {example.row + 1}.</p>}
    {row.mode === "column" && <p>This choice applies to every populated cell in the column.</p>}
  </div>;
}

export default function FindingsTable({ item, update, result, show }) {
  const [open, setOpen] = useState(null);
  const { detection, plan, parsed } = item;
  const doc = isDocument(parsed);
  const privateHeaders = new Set(plan.filter(p => p.mode === "header").map(p => p.index));
  const decide = (i, transform) => update({
    plan: plan.map((p,j) => i === j ? { ...p, transform, checked: true } : p),
    includeUnchanged: false,
  });
  if (detection[0]?.empty) return <p className="advisory">Nothing matched. Check the text for names and other details, or add a phrase below.</p>;
  return <section className={"table" + (show ? "" : " hiddenSrc")} aria-label="Treatment choices" data-testid="detection-table">
    <div className="thead"><span>{doc ? "Match" : "Field"}</span><span>Treatment</span>{show && <span>Original</span>}<span>Output</span></div>
    {detection.map((row, i) => {
      const p = plan[i];
      const example = result?.examples[i];
      const change = example && example.before !== example.after;
      const level = p.transform === "synthetic" && levelFor(p.detectorId);
      const check = (row.sensitive || row.top?.guess) && !p.checked && p.transform === "keep";
      const text = p.mode === "text";
      const column = (!show && privateHeaders.has(p.index)) || !p.header ? "Column " + (p.index + 1) : p.header;
      const name = text ? row.top?.name : p.mode === "header" ? "Heading · " + column : column;
      const matches = text ? row.top?.matches : result?.stats[i]?.sampled;
      const count = matches == null ? "" : matches.toLocaleString() + (text ? (matches === 1 ? " match" : " matches") : (matches === 1 ? " cell" : " cells"));
      const disabled = text && plan.some(pc => pc.index === p.index && pc.mode === "column" && ["redact","synthetic","hash"].includes(pc.transform));
      const expand = () => setOpen(open === p.key ? null : p.key);
      return <Fragment key={p.key}>
        {text && !doc && (detection[i-1]?.mode !== "text" || detection[i-1]?.index !== row.index) &&
          <div className="group-label">Inside {column}</div>}
        <div className={"entry" + (check ? " check" : "")} data-testid={TID.detectionRow(i)}>
          <div className="who"><h3>{name} {check && <button className="flag" aria-expanded={open === p.key} onClick={expand}>Check</button>}</h3>
            <p>{disabled ? "Column replaced" : p.transform === "generalize" ? retained[p.detectorId] || "Keeps first character" : count}
              <button className="why" aria-label={"Why " + name + " matched"} aria-expanded={open === p.key} onClick={expand}>Why?</button>
            </p>
          </div>
          <select aria-label={"Treatment for " + name + (text && !doc ? " in " + column : "")} disabled={disabled}
            data-testid={TID.transformSelect(i)} value={p.transform} onChange={e => decide(i, e.target.value)}>
            {treatments(row).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {show && <div className="old"><span className="labelmini">Original</span><span className={change ? "val" : "code"}>{example ? String(example.before) : "…"}</span></div>}
          <div className="new"><span className="labelmini">Output</span>
            <span className="val">{!example ? (disabled ? "See column" : result ? "No values" : "…") :
              change ? <em className={example.after === "[REDACTED]" ? "redacted" : "outchange"}>{String(example.after)}</em> : String(example.after)}</span>
            {level && !disabled && <button className="why source" onClick={expand} aria-expanded={open === p.key}>{level.label}</button>}
          </div>
          {open === p.key && <>
            <Reason row={row} mode={p.transform} example={example} />
            {check && <div className="confirm"><button className="link" onClick={() => { decide(i,"keep"); setOpen(null); }}>Confirm Keep</button></div>}
          </>}
        </div>
      </Fragment>;
    })}
  </section>;
}
