import JSZip from "jszip";
import { detectColumns } from "./detector.js";
import { parseFile } from "./parsers.js";
import { planFor, isDocument } from "./plan.js";
import { infoFor } from "./fakeInfo.js";
import { applyTransformations } from "./transformers.js";
import { buildOutput, buildLogJSON, bytesSha256 } from "./exporters.js";

const choices = [
  ["keep", "Keep"], ["redact", "Redact"], ["hash", "Hash"],
  ["generalize", "Mask"], ["synthetic", "Fake data"],
];

function treatments(row) {
  if (row.mode === "header") return [["keep", "Keep"], ["redact", "Rename"]];
  return choices.filter(([key]) => key !== "synthetic" || (infoFor(row.top?.detectorId) && !row.top?.guess));
}

function bulkPlan(item, selection) {
  if (selection === "suggest") return planFor(item.detection);
  return item.plan.map((p, i) => {
    const row = item.detection[i];
    if (row.empty || !treatments(row).some(([value]) => value === selection)) return p;
    return { ...p, transform: selection };
  });
}

// Unlike saved custom rules, these are exact phrases. Neither label nor ID
// contains the input. Never write a phrase to storage or a record.
function literalRules(phrases) {
  return phrases.map((phrase, i) => ({
    id: `literal-${i}`, name: `Added text ${i + 1}`, category: "one-off",
    citation: "Exact text you added for this file only.", tier: "literal",
    test: () => 0, base: 1, _custom: true,
    find: new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu"),
  }));
}

function rescan(item, input = "") {
  const phrases = [...new Map(input.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(x => [x.toLowerCase(), x])).values()];
  if (phrases.length > 50 || phrases.some(x => x.length > 500)) throw new Error("Use up to 50 phrases of 500 characters each.");
  const rules = [...item.custom, ...literalRules(phrases)];
  const detection = detectColumns(item.parsed, { customDetectors: rules });
  const prior = new Map(item.plan?.filter(p => !p.detectorId?.startsWith("literal-")).map(p => [p.key, p]));
  const plan = planFor(detection).map(p => {
    const old = prior.get(p.key);
    return old && old.detectorId === p.detectorId ? old : p;
  });
  const matches = detection.filter(d => d.top?.tier === "literal").reduce((sum,d) => sum + d.top.hits, 0);
  return { ...item, detection, plan, rules, phrases, matches, includeUnchanged: false };
}

async function readItem(file, custom = [], sample = false, sheet) {
  const parsed = await parseFile(file, sheet);
  return rescan({ file, parsed, custom, sample });
}

// Share one deterministic sequence in file order. Each revision gets a fresh
// map so a stale asynchronous preview cannot change later results.
async function previewRun(items, hasher, seed) {
  const fakes = new Map();
  const results = [];
  for (const item of items) {
    if (!item.parsed) { results.push(null); continue; }
    const result = await applyTransformations(item.parsed, item.plan, {
      hasher, seed, fakes, extra: item.rules.filter(d => d.find),
    });
    const diff = compare(item.parsed, result);
    results.push({ ...result, ...diff });
  }
  return results;
}

function compare(parsed, result) {
  let first = null, changed = 0;
  const columns = new Set();
  function note(before, after, column, row) {
    if (before === after) return;
    if (row != null) columns.add(column);
    first ??= { before, after, column, row };
    changed++;
  }
  result.headers.forEach((h, i) => note(parsed.headers[i], h, i, null));
  result.rows.forEach((r, j) => r.forEach((v, i) => note(parsed.rows[j][i], v, i, j)));
  const retained = result.headers.filter((_, i) => !columns.has(i));
  const count = isDocument(parsed) ? result.stats.reduce((n,s) => n + s.changed, 0) : changed;
  return { first, changed, retained, count };
}

const included = (item, result) => !!result && (!!result.changed || item.includeUnchanged === true);
const neutral = i => `file-${String(i + 1).padStart(2, "0")}`;

async function prepareExports(items, results, seed, batch) {
  const exports = [];
  const files = new JSZip(), records = new JSZip(), manifest = [];
  const startedAt = new Date().toISOString();
  for (const [i, item] of items.entries()) {
    const result = results[i];
    const id = neutral(i);
    if (!result) {
      manifest.push({ id, included: false, reason: "Could not read file" });
      exports.push(null);
      continue;
    }
    const { file, parsed, plan, detection, rules } = item;
    const send = included(item, result);
    const { rows, headers, stats, edits, hashKey, reused } = result;
    const output = send ? await buildOutput({ ...parsed, rows, headers }, edits) : null;
    const bytes = output && new Uint8Array(await output.blob.arrayBuffer());
    const inputHash = await bytesSha256(new Uint8Array(await file.arrayBuffer()));
    const outputHash = bytes ? await bytesSha256(bytes) : null;
    const fileName = output ? `${id}.${output.ext}` : null;
    const recordName = `${id}-${(outputHash || inputHash).slice(0, 12)}-record.json`;
    const log = buildLogJSON({
      inputFile: file, format: parsed.format, columnPlan: plan, stats, detectionResults: detection,
      inputHash, outputHash, outputFormat: output?.ext, outputFallbackReason: output?.fallbackReason,
      hashKey, seed, startedAt, finishedAt: new Date().toISOString(), meta: parsed.meta,
      customDetectors: rules, reused,
    });
    log.output = send ? { ...log.output, name: fileName, included: true, changed: result.count }
      : { included: false, reason: "No values changed", changed: 0 };
    const record = JSON.stringify(log, null, 2);
    if (batch) {
      if (send) files.file(fileName, bytes);
      records.file(recordName, record);
      manifest.push({ id, included: send, changed: result.count, fileName, recordName });
    }
    exports.push({ output, record, fileName, recordName, outputHash });
  }
  if (!batch) return { exports };
  records.file("manifest.json", JSON.stringify(manifest, null, 2));
  const zip = book => book.generateAsync({ type: "blob" });
  return { exports, bundle: manifest.some(f => f.included) ? await zip(files) : null, records: await zip(records) };
}

export { treatments, bulkPlan, rescan, readItem, previewRun, prepareExports, included, neutral };
