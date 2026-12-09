// The tool's visible name is PII Redactorium (Ben, 2026-12-09): the record and messages use the full name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectColumns } from "../src/redactorium/lib/detector.js";
import { applyTransformations } from "../src/redactorium/lib/transformers.js";
import { buildLogJSON } from "../src/redactorium/lib/exporters.js";
import { planFor } from "../src/redactorium/lib/plan.js";
import { parseFile } from "../src/redactorium/lib/parsers.js";

test("the change record names the tool PII Redactorium", async () => {
  const parsed = { kind: "csv", format: "csv", headers: ["email"], rows: [["ada@example.org"]] };
  const findings = detectColumns(parsed), plan = planFor(findings);
  const applied = await applyTransformations(parsed, plan);
  const record = buildLogJSON({ inputFile: { name: "synthetic.csv", size: 20 }, format: "csv",
    columnPlan: plan, stats: applied.stats, detectionResults: findings, inputHash: "input", outputHash: "output" });
  assert.equal(record.tool, "PII Redactorium");
});

test("an unsupported file names the tool PII Redactorium once", async () => {
  await assert.rejects(parseFile(new File(["x"], "notes.xyz")), (error) => {
    assert.equal(error.message, "PII Redactorium can't read .xyz files. Try CSV, Excel, Word, PDF, or a text or log file.");
    return true;
  });
});
