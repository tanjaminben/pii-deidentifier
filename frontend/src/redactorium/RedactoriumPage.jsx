import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Masthead from "./components/Masthead";
import Footer from "./components/Footer";
import FileDropZone from "./components/FileDropZone";
import DetectionView, { Scope } from "./components/DetectionView";
import ActionBar, { Advanced } from "./components/ActionBar";
import Downloads, { BatchFiles, Inspect } from "./components/BatchView";
import { makeHasher, newSyntheticSeed } from "./lib/transformers";
import { compileRule } from "./lib/customRules";
import { included, prepareExports, previewRun, readItem } from "./lib/review";
import { isDocument } from "./lib/plan";
import "./review.css";

// The sample gallery always shows both sides. Uploaded files and pasted text
// share this one default. Kept values remain readable in the output.
const SHOW_UPLOADED_ORIGINALS = false;

export default function Redactorium({ embedded = false, Help }) {
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(0);
  // Visibility belongs to the viewer. It never triggers a new file transformation.
  const [originals, setOriginals] = useState({});
  const [batch, setBatch] = useState(false);
  const [delivery, setDelivery] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [salt, setSalt] = useState("");
  const [seed, setSeed] = useState("");
  const [custom, setCustom] = useState([]);
  const [run, setRun] = useState(0);
  const generation = useRef(0);
  const serial = useRef(0);
  const heading = useRef(null);
  const previous = useRef(null);
  const item = items[active];
  const show = originals[item?.id] ?? (item?.sample || SHOW_UPLOADED_ORIGINALS);
  const stage = !items.length ? 1 : delivery ? 3 : 2;

  // Keys belong to a run, never to a render, switch of file, or trip back
  // from Inspect. Work from a previous revision can't replace this preview.
  const keys = useMemo(() => ({ hasher: makeHasher(salt), seed: seed || newSyntheticSeed(), run }), [run, salt, seed]);
  const results = preview?.items === items && preview.keys === keys ? preview.results : null;
  const result = results?.[active];
  useEffect(() => {
    if (!items.length) return;
    let cancelled = false;
    keys.hasher.then(hash => previewRun(items, hash, keys.seed))
      .then(next => { if (!cancelled) setPreview({ items, keys, results: next }); })
      .catch(e => { if (!cancelled) setError(e.message || "Could not update the preview."); });
    return () => { cancelled = true; };
  }, [items, keys]);

  const reset = useCallback(() => {
    generation.current++;
    setRun(n => n + 1);
    setOriginals({}); setItems([]); setActive(0); setDelivery(null); setPreview(null);
    setSalt(""); setSeed(""); setBusy(""); setError(""); setBatch(false);
  }, []);

  useEffect(() => {
    const message = e => { if (e.origin === window.location.origin && e.data?.toolkit === "reset") reset(); };
    const stop = e => { if (Array.from(e.dataTransfer?.types || []).includes("Files")) e.preventDefault(); };
    window.addEventListener("message", message);
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("message", message);
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, [reset]);

  useEffect(() => {
    const focus = previous.current && previous.current !== stage;
    previous.current = stage;
    if (!focus) return;
    const target = heading.current || document.querySelector('[data-testid="choose-file-btn"]');
    target?.focus({ preventScroll: true });
    window.scrollTo(0,0);
  }, [stage]);

  async function work(label, task) {
    if (busy) return;
    const id = ++generation.current;
    setBusy(label); setError("");
    try {
      const finish = await task();
      if (id === generation.current) finish();
    } catch (e) {
      if (id === generation.current) setError(e.message || "Something went wrong. Try a fresh copy of the file.");
    } finally {
      if (id === generation.current) setBusy("");
    }
  }

  const update = (changes, index = active) => {
    setError("");
    setItems(list => list.map((entry,i) => i === index ? { ...entry, ...changes } : entry));
  };
  const read = (files, sample) => {
    if (!files.length) return;
    const many = batch || files.length > 1;
    work(many ? "Reading files…" : "Reading the file…", async () => {
      const rules = custom.map(compileRule);
      const added = [];
      for (const file of files) {
        const id = ++serial.current;
        try {
          const data = await readItem(file, rules, sample);
          added.push({ ...data, id });
        } catch (e) {
          if (!many) throw e;
          added.push({ id, file, error: e.message || "Could not read this file." });
        }
      }
      const next = items.concat(added);
      return () => {
        setBatch(many);
        setItems(next);
        if (!item?.parsed) setActive(Math.max(0, next.findIndex(x => x.parsed)));
      };
    });
  };
  const changeSheet = sheet => work("Reading sheet…", async () => {
    const next = await readItem(item.file, item.custom, item.sample, sheet);
    return () => {
      const id = ++serial.current;
      setOriginals(values => ({ ...values, [id]: show }));
      update({ ...next, id });
    };
  });
  const remove = index => {
    if (items.length === 1) { reset(); return; }
    const remaining = items.filter((_,i) => i !== index);
    setItems(remaining);
    setActive(Math.max(0, remaining.findIndex(x => x.parsed)));
    setError("");
  };
  const apply = () => work("Preparing the output…", async () => {
    const next = await prepareExports(items, results, keys.seed, batch);
    return () => setDelivery(next);
  });
  const usable = items.some(x => x.parsed);
  const doc = item?.parsed && isDocument(item.parsed);
  const n = results?.filter((r,i) => included(items[i],r)).length || 0;
  const count = batch ? n + " of " + items.length + " included" :
    !result ? "Updating…" : result.count.toLocaleString() + (result.count === 1 ? " change" : " changes");
  const checks = item?.plan?.filter((p,i) => !p.checked && p.transform === "keep" &&
    (item.detection[i].sensitive || item.detection[i].top?.guess)).length;
  const secondary = batch ? "Check the ZIP contents" : checks ? checks + " to check" :
    doc ? "Check names in the text" : "Review kept fields";

  return <>
    {!embedded && <Masthead />}
    <div id="rd-studio" data-stage={stage} aria-busy={!!busy}>
      <div className="status" role="status">{busy}</div>
      {error && <div role="alert" className="advisory">{error}</div>}
      <div inert={!!busy} className="surface">
        {!items.length ? <FileDropZone {...{ batch, setBatch, read, Help, busy }} onRulesChange={setCustom} /> :
          <div className="panel">
            <div className="sheet">
              <div className="top spread">
                <div>
                  <h2 tabIndex={-1} ref={heading}>{delivery ? "Check the output" : batch ? "Batch review" : item.file.name}</h2>
                  {!batch && <>
                    {delivery && <p className="small">{item.file.name}</p>}
                    <Scope parsed={item.parsed} changeSheet={!delivery && changeSheet} />
                  </>}
                </div>
                <div className="actions">
                  {delivery && <button className="link" data-action="back-treatments" data-testid="reset-btn" onClick={() => setDelivery(null)}>Edit choices</button>}
                  <button className="link" data-action="change-file" onClick={reset}>{batch ? "Start over" : "Change file"}</button>
                </div>
              </div>
              {batch && <BatchFiles {...{ items, results, active, select: setActive, update, remove, read, delivery }} />}
              {item?.parsed && <>
                {batch && <div className="file-title"><h3>{item.file.name}</h3><Scope parsed={item.parsed} changeSheet={!delivery && changeSheet} /></div>}
                {!delivery && !batch && result && !result.changed &&
                  <label className="toggle"><input type="checkbox" checked={item.includeUnchanged}
                    onChange={e => update({ includeUnchanged: e.target.checked })} />Include without value changes</label>}
                {delivery && result ? <Inspect key={item.id} item={item} result={result} file={delivery.exports[active]} show={show} /> :
                  <DetectionView key={item.id} {...{ item, result, update, Help }} show={show}
                    setShow={checked => setOriginals(values => ({ ...values, [item.id]: checked }))}
                    advanced={!embedded && <Advanced {...{ item, update, salt, setSalt, seed, setSeed }} />} />}
              </>}
              {delivery && <Downloads {...{ batch, delivery, Help }} />}
            </div>
            {!delivery && usable && <ActionBar {...{ count, secondary, busy }} ready={!!results && n > 0} onApply={apply} />}
          </div>}
      </div>
    </div>
    {!embedded && <Footer />}
  </>;
}
