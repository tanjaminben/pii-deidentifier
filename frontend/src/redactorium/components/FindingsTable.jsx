import { TID } from "@/redactorium/constants/testIds";
import { ChevronDown } from "lucide-react";
import { confidenceWord, CONFIDENCE_HELP, infoFor, levelFor } from "@/redactorium/lib/fakeInfo";

// The confidence in words, with the score and what it means on hover.
const Confidence = ({ t, testId }) => (
  <span data-testid={testId} className="red-confidence" title={`${CONFIDENCE_HELP} Score ${t.confidence.toFixed(2)}.`}
    aria-label={`Confidence ${confidenceWord(t.confidence)}, ${t.confidence.toFixed(2)}`}>{confidenceWord(t.confidence)}</span>
);

// The rule and, on hover, what it can miss.
const missesFor = (t) => { const info = t && infoFor(t.detectorId); return info ? `Can miss: ${info.misses}` : undefined; };

// Beside a fake: how sure we are the fake belongs to no one.
function FakeTag({ row, plan }) {
  const level = plan.transform === "synthetic" && row.top ? levelFor(row.top.detectorId) : null;
  if (!level) return null;
  const info = infoFor(row.top.detectorId);
  // Focusable, so keyboard and screen-reader users reach what the hover text says.
  return <span className={`red-fake-tag red-fake-${level.id}`} tabIndex={0} title={`${level.what} ${info.fake}`} aria-label={`${level.label}: ${level.what} ${info.fake}`}>{level.label}</span>;
}

export const TRANSFORM_OPTIONS = [
  { v: "keep",       label: "Keep" },
  { v: "redact",     label: "Redact" },
  { v: "hash",       label: "Replace with a code" },
  { v: "generalize", label: "Make less exact" },
  { v: "synthetic",  label: "Swap for fakes" },
];

// Fakes exist only for the built-in kinds; a custom rule's matches can be kept, redacted,
// replaced with a code, or made less exact.
export const canFake = (top) => !!top && !String(top.detectorId).startsWith("custom:");

// What the row is about, for the select's accessible name ("Treatment for email").
const subject = (row) => (row.mode === "text" && row.top ? `${row.top.name} in ${row.header}`
  : row.mode === "header" ? `the column name ${row.header}` : row.header || "unnamed column");

// A column name holding personal data is kept or renamed; nothing else applies to it.
const HEADER_OPTIONS = [{ v: "keep", label: "Keep the name" }, { v: "redact", label: "Rename to a number" }];

// A column with nothing found still needs a look: pattern matching misses whole kinds.
export const NOTHING_FOUND = "Nothing matched. Check it yourself";

// A row found inside text says, on its own line, how many matches its treatment will change.
export const detectedLabel = (row) => {
  const t = row.top;
  const name = `${t.name}${t.isCustom ? " (custom rule)" : ""}`;
  if (row.mode === "header") return <>{name}<span className="red-count">in the column name</span></>;
  if (row.mode !== "text") return name;
  return (
    <>
      {name}
      <span className="red-count">{t.matches.toLocaleString()} {t.matches === 1 ? "match" : "matches"} in the text</span>
    </>
  );
};

function TransformSelect({ testId, row, plan, onChange }) {
  return (
    <div className="red-treatment">
      <select
        data-testid={testId}
        value={plan.transform}
        aria-label={`Treatment for ${subject(row)}`}
        onChange={(e) => onChange({ ...plan, transform: e.target.value })}
      >
        {(row.mode === "header" ? HEADER_OPTIONS : TRANSFORM_OPTIONS.filter((o) => o.v !== "synthetic" || canFake(row.top))).map((o) => (
          <option key={o.v} value={o.v}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="red-treatment-chevron" aria-hidden="true" />
      <FakeTag row={row} plan={plan} />
    </div>
  );
}

/**
 * The findings table (DESIGN-SYSTEM §3): Column, Detected, Confidence, Citation, Treatment.
 * Confidence reads High, Medium or Low; the rule shows what it can miss on hover, and a fake
 * carries a tag saying how sure we are it belongs to no one (lib/fakeInfo.js).
 * Cards below the width where the table fits whole (a frame of 1074px), so no select is
 * ever clipped. `idPrefix` keeps test ids unique when batch mode shows several files.
 */
export default function FindingsTable({ detection, columnPlan, onPlanChange, idPrefix = "" }) {
  const sel = (i) => (idPrefix ? `${idPrefix}-transform-${i}` : TID.transformSelect(i));
  const rowId = (i) => (idPrefix ? `${idPrefix}-row-${i}` : TID.detectionRow(i));
  return (
    <>
      <div className="red-cards mt-6">
        {detection.map((row, i) => {
          const t = row.top;
          return (
            <div key={row.key} data-testid={rowId(i)} className="red-finding-card">
              <div className="red-finding-card-head">
                <span className="mono text-sm">{row.header || <em className="red-muted">(unnamed)</em>}</span>
                {t && <Confidence t={t} testId={idPrefix ? undefined : TID.confidencePill(i)} />}
              </div>
              <p className="red-finding-card-line">
                {t ? (
                  <>
                    <span data-testid={idPrefix ? undefined : TID.detectorBadge(i)}>{detectedLabel(row)}</span> <span className="red-card-citation" title={missesFor(t)}>{t.citation}</span>
                  </>
                ) : <span className="red-muted">{NOTHING_FOUND}</span>}
              </p>
              <TransformSelect testId={sel(i)} row={row} plan={columnPlan[i]} onChange={(np) => onPlanChange(i, np)} />
            </div>
          );
        })}
      </div>

      <div className="red-table mt-4">
        <div className="overflow-x-auto">
          <table data-testid={idPrefix ? `${idPrefix}-table` : TID.detectionTable} className="editorial-table" style={{ minWidth: 780 }}>
            <thead>
              <tr>
                <th style={{ width: 180 }}>Column</th>
                <th style={{ width: 190 }}>Detected</th>
                <th style={{ width: 110 }}>Confidence</th>
                <th>Citation</th>
                <th style={{ width: 220 }}>Treatment</th>
              </tr>
            </thead>
            <tbody>
              {detection.map((row, i) => {
                const t = row.top;
                return (
                  <tr key={row.key} data-testid={rowId(i)}>
                    <td className="mono">{row.header || <em className="red-muted">(unnamed)</em>}</td>
                    <td>
                      {t ? (
                        <span data-testid={idPrefix ? undefined : TID.detectorBadge(i)}>{detectedLabel(row)}</span>
                      ) : <span className="red-muted">{NOTHING_FOUND}</span>}
                    </td>
                    <td>
                      {t ? (
                        <Confidence t={t} testId={idPrefix ? undefined : TID.confidencePill(i)} />
                      ) : <span className="red-muted">—</span>}
                    </td>
                    <td className="red-muted" title={missesFor(t)}>{t ? t.citation : "—"}</td>
                    <td>
                      <TransformSelect testId={sel(i)} row={row} plan={columnPlan[i]} onChange={(np) => onPlanChange(i, np)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
