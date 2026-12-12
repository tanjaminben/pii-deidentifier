import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { sampleFile } from "../src/redactorium/lib/samples.js";
import { bulkPlan, prepareExports, previewRun, readItem, rescan } from "../src/redactorium/lib/review.js";
import { makeHasher, generalize, synthetic } from "../src/redactorium/lib/transformers.js";

const read = (text, name = "case.txt") => readItem(new File([text], name));
const run = async items => previewRun(items, await makeHasher(), "review");
const unzip = async blob => JSZip.loadAsync(await blob.arrayBuffer());

test("Header guesses are kept, sensitive fields flagged and actual reset URLs treated", async () => {
  const item = await read("Member No,City,Salary,Diagnosis,Gender,Ethnicity\nMBR-448812,Unknown,12800,Pending,A,B", "members.csv");
  assert.ok(item.plan.every(p => p.transform === "keep"));
  assert.ok(item.detection[0].top.guess);
  assert.ok(item.detection[1].top.guess);
  assert.ok(item.detection.slice(2).every(row => row.sensitive));
  const link = await read("Reset here https://example.org/?token=sample");
  assert.ok(!(await run([link]))[0].rows[0][0].includes("token"));
});

test("Only the overlapping NHS phone match disappears", async () => {
  const item = await readItem(sampleFile("nhs-patients"));
  assert.deepEqual(item.plan.filter(p => p.index === 0).map(p => p.detectorId), ["nhs"]);
  item.plan[0].transform = "keep";
  const [r] = await run([item]);
  assert.deepEqual(r.rows.map(x => x[0]), item.parsed.rows.map(x => x[0]));
  const mixed = await read("nhs_number\n999 123 5671\n999 123 6783\n999 123 5671 and call +1 415 555 0134", "patients.csv");
  mixed.plan.find(p => p.mode === "column").transform = "keep";
  assert.equal((await run([mixed]))[0].rows[2][0], "999 123 5671 and call [REDACTED]");
});

test("Exact phrases in long documents do not enter the record or a later file", async () => {
  const subject = "Mira [Jones]+";
  const original = await read("Subject for a ticket\n" + "follow up\n".repeat(250) + "ask " + subject + " or " + subject.toLowerCase());
  const item = rescan(original, subject);
  const [r] = await run([item]);
  assert.equal(r.first.row, 251);
  assert.equal(r.count, 2);
  assert.equal(r.first.after, "ask [REDACTED] or [REDACTED]");
  const pkg = await prepareExports([item], [r], "review", false);
  assert.doesNotMatch(pkg.exports[0].record, /Mira|Jones|reviewer_note|SafeSeed|no network/);
  assert.equal((await run([rescan(item), original])).every(v => v.changed === 0), true);
});

test("No-change files are excluded by default and stay separate from internal records", async () => {
  const items = [await readItem(sampleFile("contacts")), await read("Please see Mira Jones today.", "Mira Jones.txt")];
  const results = await run(items);
  const pkg = await prepareExports(items, results, "review", true);
  const files = await unzip(pkg.bundle);
  assert.deepEqual(Object.keys(files.files), ["file-01.csv"]);
  const csv = Papa.parse(await files.file("file-01.csv").async("string")).data;
  assert.deepEqual(csv.slice(1), results[0].rows);
  const internal = await unzip(pkg.records);
  assert.deepEqual(Object.keys(internal.files).sort(), [...pkg.exports.map(x => x.recordName), "manifest.json"].sort());
  assert.equal(JSON.parse(pkg.exports[1].record).output.included, false);
  items[1].includeUnchanged = true;
  const explicit = await unzip((await prepareExports(items, results, "review", true)).bundle);
  assert.equal(await explicit.file("file-02.txt").async("string"), "Please see Mira Jones today.");
});

test("Batch, Back and Apply share hash values and fakes", async () => {
  const items = await Promise.all([1,2].map(() => readItem(sampleFile("contacts"))));
  const key = await makeHasher();
  items.forEach(item => { item.plan[1].transform = "hash"; });
  const both = await previewRun(items, key, "a");
  assert.deepEqual(both[0].rows, both[1].rows);
  assert.deepEqual((await previewRun(items, key, "a"))[0].rows, both[0].rows);
  const pkg = await prepareExports(items, both, "a", true);
  for (const [i, file] of pkg.exports.entries()) {
    assert.deepEqual(Papa.parse(await file.output.blob.text()).data.slice(1), both[i].rows);
  }
});

test("A selected Excel sheet survives alone and the record identifies omissions", async () => {
  const wb = XLSX.utils.book_new();
  for (const name of ["Empty","First","Second"]) XLSX.utils.book_append_sheet(wb,
    XLSX.utils.aoa_to_sheet(name === "Empty" ? [] : [["email"], [name + "@example.com"]]), name);
  const file = new File([XLSX.write(wb, { type: "array" })], "sample.xlsx");
  assert.equal((await readItem(file)).parsed.meta.sheetName, "First");
  const item = await readItem(file, [], false, "Second");
  const pkg = await prepareExports([item], await run([item]), "review", false);
  const result = pkg.exports[0];
  assert.deepEqual(XLSX.read(await result.output.blob.arrayBuffer()).SheetNames, ["Second"]);
  assert.deepEqual(JSON.parse(result.record).sheets, { read: "Second", left_out: ["Empty","First"] });
});

test("Copying an Excel sheet to CSV protects formula-like text without changing the workbook", async () => {
  const wb = XLSX.utils.book_new();
  const cells = [["Contact","Balance","Email"],["+1 415 555 0134",-24,"demo@example.org"]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cells), "Contacts");
  const item = await readItem(new File([XLSX.write(wb, { type: "array" })], "people.xlsx"));
  item.plan = bulkPlan(item, "keep");
  item.includeUnchanged = true;
  const pkg = await prepareExports([item], await run([item]), "review", false);
  const { output } = pkg.exports[0];
  assert.deepEqual(Papa.parse(output.text).data[1], ["'+1 415 555 0134","-24","demo@example.org"]);
  assert.equal(XLSX.read(await output.blob.arrayBuffer()).Sheets.Contacts.A2.v, cells[1][0]);
});

test("Mask and synthetic values give meaningful output", async () => {
  assert.equal(generalize("Scientist","job_title"), "[REDACTED]");
  assert.doesNotMatch(synthetic("email", () => 0), /ada|grace/);
  const item = await readItem(sampleFile("contacts"));
  assert.deepEqual(bulkPlan(item,"suggest"), item.plan);
  for (const key of ["keep","redact"]) assert.ok(bulkPlan(item,key).every(p => p.transform === key));
});
