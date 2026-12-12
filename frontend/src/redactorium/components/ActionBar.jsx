import { TID } from "../constants/testIds";
import PresetsBar from "./PresetsBar";

export function Advanced({ item, update, salt, setSalt, seed, setSeed }) {
  return (
      <details className="red-advanced">
        <summary>Advanced: code key, fake values, presets</summary>
        <div className="red-advanced-grid">
          <div className="flex flex-col">
            <label className="field-label mb-1" htmlFor="red-salt">Code key (optional)</label>
            <input
              id="red-salt"
              data-testid={TID.saltInput}
              value={salt}
              onChange={(e) => setSalt(e.target.value)}
              className="red-adv-input"
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" className="text-action self-start" onClick={() => setSalt(Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join(""))}>Make a strong key</button>
            <span className="red-adv-help">Empty: a new random key for this file or batch. The same key gives the same codes in every file, and anyone who has it can rebuild the code for a short value like an SSN or a phone number by trying them all. Use a long random key and keep it private.</span>
          </div>
          <div className="flex flex-col">
            <label className="field-label mb-1" htmlFor="red-seed">Fake-value seed</label>
            <input
              id="red-seed"
              data-testid={TID.seedInput}
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              className="red-adv-input"
              autoComplete="off"
              spellCheck={false}
            />
            <span className="red-adv-help">The same seed gives the same fake values.</span>
          </div>
        </div>
        <PresetsBar columnPlan={item.plan} detection={item.detection} onPlanChange={plan => update({ plan })} />
      </details>
  );
}

export default function ActionBar({ count, secondary, busy, onApply, ready }) {
  return <div className="bar">
    <div aria-live="polite"><b>{count}</b><p className="small">{secondary}</p></div>
    <button data-testid={TID.applyBtn} className="btn" onClick={onApply} disabled={!ready || busy}>
      {busy ? "Working…" : "Apply changes"}
    </button>
  </div>;
}
