// Each sample finds what its label promises, and the preview shows what the treatments do.
import { test } from "node:test";
import assert from "node:assert/strict";
import Papa from "papaparse";
import { buildOutput } from "../src/redactorium/lib/exporters.js";
import { SAMPLES, sampleFile } from "../src/redactorium/lib/samples.js";
import { parseFile } from "../src/redactorium/lib/parsers.js";
import { detectColumns } from "../src/redactorium/lib/detector.js";
import { planFor } from "../src/redactorium/lib/plan.js";
import { previewOf, PREVIEW_ROWS } from "../src/redactorium/lib/preview.js";
import { applyTransformations } from "../src/redactorium/lib/transformers.js";

const EXPECT = {
  contacts: ["person_name", "email", "phone", "dob", "ssn", "credit_card", "address_street", "postal_us", "ipv4", "company", "job_title"],
  employees: ["person_name", "email", "phone", "dob", "ssn", "address_street", "place_us"],
  "support-log": ["email", "ipv4", "ipv6", "credit_card", "mac", "ssn", "phone", "url"],
  "nhs-patients": ["nhs", "person_name", "postal_uk", "dob", "email"],
};

for (const sample of SAMPLES) {
  test(`sample ${sample.id} finds its kinds and previews changes`, async () => {
    const parsed = await parseFile(sampleFile(sample.id));
    const det = detectColumns(parsed);
    const found = new Set(det.map((r) => r.top?.detectorId).filter(Boolean));
    for (const id of EXPECT[sample.id]) assert.ok(found.has(id), `${sample.id} finds ${id}`);
    const plan = planFor(det);
    const preview = previewOf(parsed, plan, await applyTransformations(parsed, plan));
    assert.ok(preview.rows.length > 0 && preview.rows.length <= PREVIEW_ROWS);
    assert.ok(preview.rows.flat().some((c) => c.changed), "the default plan changes something");
  });
}

test("the preview follows the plan: Keep everywhere changes nothing", async () => {
  const parsed = await parseFile(sampleFile("contacts"));
  const plan = planFor(detectColumns(parsed)).map((p) => ({ ...p, transform: "keep" }));
  const preview = previewOf(parsed, plan, await applyTransformations(parsed, plan));
  assert.equal(preview.rows.length, PREVIEW_ROWS);
  assert.ok(preview.rows.flat().every((c) => !c.changed));
});

test("a document preview shows only lines a treatment changes", async () => {
  const parsed = await parseFile(new File(["nothing here\nmail ada@example.org\nstill nothing\n"], "n.txt", { type: "text/plain" }));
  const plan = planFor(detectColumns(parsed));
  const preview = previewOf(parsed, plan, await applyTransformations(parsed, plan));
  assert.equal(preview.rows.length, 1);
  assert.match(preview.rows[0][0].before, /ada@example\.org/);
});

test("fake and keyed preview values match the exported CSV with more than five rows", async () => {
  const parsed = { kind: "table", format: "csv", headers: ["email", "phone", "ip"],
    rows: Array.from({ length: 9 }, (_, i) => [`user${i}@example.org`, `+44 7700 90012${i}`, `192.0.2.${i + 1}`]) };
  const plan = planFor(detectColumns(parsed)).map(p => ({
    ...p, transform: p.detectorId === "email" ? "hash" : "synthetic"
  }));
  for (const settings of [{}, { salt: "user-provided key", seed: "repeat this" }]) {
    const applied = await applyTransformations(parsed, plan, settings);
    const shown = previewOf(parsed, plan, applied).rows.map(row => row.map(cell => cell.after));
    assert.match(shown[0][1], /^\(\d{3}\) 555-01\d{2}$/);
    const exported = await buildOutput({ ...parsed, headers: applied.headers, rows: applied.rows });
    assert.deepEqual(Papa.parse(exported.text).data.slice(1, 6), shown);
  }
});
