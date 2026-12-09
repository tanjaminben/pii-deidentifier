// Regression tests for the adversarial review of 2026-12-08
// (pii-deidentifier/.local/ADVERSARIAL-REVIEW-FINDINGS-20261208.md).
import test from "node:test";
import assert from "node:assert/strict";
import { detectColumns, headerWords } from "../src/redactorium/lib/detector.js";
import { applyTransformations, generalize, synthetic, makeRng } from "../src/redactorium/lib/transformers.js";
import { buildLogJSON } from "../src/redactorium/lib/exporters.js";
import { scanText } from "../src/redactorium/lib/textScan.js";
import { previewOf } from "../src/redactorium/lib/preview.js";

const table = (headers, rows) => ({ kind: "table", format: "csv", headers, rows, meta: {} });
const planFrom = (detection, override = {}) => detection.map((d) => ({
  key: d.key, mode: d.mode, index: d.index, header: d.header,
  detectorId: d.top?.detectorId || null, transform: override[d.key] ?? d.suggested,
}));
const topOf = (detection, header) => detection.find((d) => d.mode === "column" && d.header === header)?.top?.detectorId || null;

test("H1: personal data in the header row is found, renamed, and kept out of the record", async () => {
  const parsed = table(
    ["Week", "Ada Lovelace", "Grace Hopper (grace.hopper@example.com)", "Alan Turing 415-555-0134", "Start Date"],
    [["1", "x", "x", "x", "2026-01-05"], ["2", "x", "", "x", "2026-01-12"]],
  );
  const detection = detectColumns(parsed);
  const heads = detection.filter((d) => d.mode === "header");
  assert.deepEqual(heads.map((d) => d.index), [1, 2, 3], "the three people, not Week or Start Date");
  // An email or phone in the name defaults to a number; a bare name is a guess the reader confirms.
  assert.deepEqual(heads.map((d) => d.suggested), ["keep", "redact", "redact"]);
  const plan = planFrom(detection, { "head:1": "redact" });
  const applied = await applyTransformations(parsed, plan, { seed: "t" });
  assert.deepEqual(applied.headers, ["Week", "column_2", "column_3", "column_4", "Start Date"]);
  const log = buildLogJSON({
    inputFile: { name: "roster.csv", size: 10 }, format: "csv", columnPlan: plan, stats: applied.stats,
    detectionResults: detection, inputHash: "a", outputHash: "b", hashKey: "random",
    startedAt: "", finishedAt: "",
  });
  const json = JSON.stringify(log);
  for (const leak of ["Lovelace", "Hopper", "grace.hopper", "Turing", "415-555-0134"]) assert.ok(!json.includes(leak), leak);
  const preview = await previewOf(parsed, plan, { hasher: async (v) => v });
  assert.ok(!preview.columns.some((c) => /Lovelace|Hopper|Turing/.test(c)), "the preview shows the new names");
});

test("H1: a header kept as is stays, and a headerless file gets no header findings", async () => {
  const parsed = table(["Name", "Ada Lovelace"], [["x", "y"]]);
  const detection = detectColumns(parsed);
  const head = detection.find((d) => d.mode === "header");
  const applied = await applyTransformations(parsed, planFrom(detection, { [head.key]: "keep" }), { seed: "t" });
  assert.equal(applied.headers[1], "Ada Lovelace");
  const headerless = { ...table(["column_1"], [["Ada Lovelace"]]), meta: { headerless: true } };
  assert.equal(detectColumns(headerless).filter((d) => d.mode === "header").length, 0);
});

test("H2: ITINs and other 9XX numbers are SSN findings, in text and in columns", () => {
  const kinds = (t) => scanText(t).map((s) => `${s.detectorId}=${s.value}`);
  assert.deepEqual(kinds("ITIN 987-88-4321 on file"), ["ssn=987-88-4321"]);
  assert.deepEqual(kinds("ITIN: 987884321"), ["ssn=987884321"]);
  const detection = detectColumns(table(["ref"], [["912-70-1234"], ["987-88-4321"]]));
  assert.equal(topOf(detection, "ref"), "ssn");
});

test("H3: camelCase, roster and tax headers are recognized", () => {
  assert.equal(headerWords("StudentName"), "Student Name");
  assert.equal(headerWords("dateOfBirth"), "date Of Birth");
  const parsed = table(
    ["StudentName", "InstructorName", "Participant", "DateOfBirth", "Birthdate", "TIN", "Contact", "NI number", "Lat", "UserName"],
    [
      ["ada lovelace", "grace hopper", "alan turing", "12/10/85", "10.12.85", "078051120", "4155550134", "QQ 12 34 56 C", "51.5014", "alovelace"],
      ["mary seacole", "edith clarke", "katherine johnson", "03/04/90", "04.03.90", "219099999", "4155550199", "QQ 65 43 21 A", "40.7128", "mseacole"],
    ],
  );
  const d = detectColumns(parsed);
  assert.equal(topOf(d, "StudentName"), "person_name");
  assert.equal(topOf(d, "InstructorName"), "person_name");
  assert.equal(topOf(d, "Participant"), "person_name");
  assert.equal(topOf(d, "DateOfBirth"), "dob");
  assert.equal(topOf(d, "Birthdate"), "dob");
  assert.equal(topOf(d, "TIN"), "ssn");
  assert.equal(topOf(d, "Contact"), "phone");
  assert.equal(topOf(d, "NI number"), "uk_nino");
  assert.equal(topOf(d, "Lat"), "geo_coord");
  assert.equal(topOf(d, "UserName"), "username");
});

test("H3: weak hints and two-digit dates do not flag ordinary columns", () => {
  const d = detectColumns(table(["Order", "Updated", "Contact"], [["100234", "12/10/85", "Ada Lovelace"], ["100235", "03/04/90", "Grace Hopper"]]));
  assert.equal(topOf(d, "Order"), null);
  assert.equal(topOf(d, "Updated"), null);
  assert.equal(topOf(d, "Contact"), "person_name");
});

test("M6: an SSN column of never-issued test numbers is an SSN column, not phones", () => {
  const d = detectColumns(table(["ssn"], [["560-58-0000"], ["123-00-4567"], ["560-12-0000"]]));
  assert.equal(topOf(d, "ssn"), "ssn");
});

test("M7: masking a cell with two phone numbers masks both", () => {
  assert.equal(generalize("415 555 0134 / 415 555 0199", "phone"), "415 *** **** / 415 *** ****");
  assert.equal(generalize("(415) 555-0134", "phone"), "(415) ***-****");
  assert.equal(generalize("call the front desk", "phone"), "[REDACTED]");
});

test("M12: digits inside a SHA-256 hash are not a card number", () => {
  const hash = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
  const inside = "ab" + "4242424242424242" + "cdef0123456789abcdef0123456789ab";
  assert.equal(scanText(hash).filter((s) => s.detectorId === "credit_card").length, 0);
  assert.equal(scanText(inside).filter((s) => s.detectorId === "credit_card").length, 0);
  assert.equal(scanText("card 4242 4242 4242 4242").filter((s) => s.detectorId === "credit_card").length, 1);
});

test("new kinds: fakes are never-issued, reserved or plainly fake", () => {
  const rng = makeRng(7);
  for (let i = 0; i < 200; i++) {
    assert.match(synthetic("uk_nino", rng), /^QQ \d{2} \d{2} \d{2} [A-D]$/);
    assert.match(synthetic("mac", rng), /^00:00:5e:00:53:[0-9a-f]{2}$/);
    assert.match(synthetic("username", rng), /^test-user-[0-9a-z]{6}$/);
    assert.match(synthetic("passport", rng), /^X00\d{6}$/);
    assert.match(synthetic("ipv6", rng), /^2001:db8::/);
  }
  assert.equal(generalize("51.50144, -0.14189", "geo_coord"), "51.5, -0.1");
  assert.equal(generalize("QQ 12 34 56 C", "uk_nino"), "QQ ** ** ** *");
});

// ---- Word (M8, M9) ----
import JSZip from "jszip";
import { parseFile } from "../src/redactorium/lib/parsers.js";
import { planFor } from "../src/redactorium/lib/plan.js";
import { buildOutput } from "../src/redactorium/lib/exporters.js";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
async function docx(parts) {
  const zip = new JSZip();
  for (const [name, text] of Object.entries(parts)) zip.file(name, text);
  const file = new File([await zip.generateAsync({ type: "uint8array" })], "t.docx");
  const parsed = await parseFile(file);
  const plan = planFor(detectColumns(parsed)).map((p) => ({ ...p, transform: "redact" }));
  const applied = await applyTransformations(parsed, plan);
  const output = await buildOutput({ ...parsed, rows: applied.rows }, applied.edits);
  return { parsed, plan, readback: await JSZip.loadAsync(await output.blob.arrayBuffer()) };
}

test("M8: a phone typed with non-breaking hyphens is found and removed whole", async () => {
  const body = `<w:document ${W}><w:body><w:p><w:r><w:t xml:space="preserve">Call 415</w:t><w:noBreakHyphen/><w:t>555</w:t><w:noBreakHyphen/><w:t xml:space="preserve">0177 today</w:t></w:r></w:p></w:body></w:document>`;
  const { plan, readback } = await docx({ "word/document.xml": body });
  assert.ok(plan.some((p) => p.detectorId === "phone"));
  const out = await readback.file("word/document.xml").async("string");
  assert.doesNotMatch(out, /415|0177|noBreakHyphen/);
  assert.match(out, /today/);
});

test("M9: more properties cleared, odd parts read, unread parts reported", async () => {
  const core = `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier>Ada Lovelace file</dc:identifier><cp:category>HR Ada</cp:category><cp:contentStatus>Ada draft</cp:contentStatus></cp:coreProperties>`;
  const app = `<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Template>C:\Users\alovelace\t.dotm</Template><HyperlinkBase>C:\Users\alovelace\</HyperlinkBase></Properties>`;
  const doc = `<w:document ${W}><w:body><w:p><w:sdt><w:sdtPr><w:tag w:val="ada.lovelace@example.org"/></w:sdtPr></w:sdt><w:r><w:rPr><w:vanish/></w:rPr><w:t>secret</w:t></w:r></w:p></w:body></w:document>`;
  const odd = `<w:hdr ${W}><w:p><w:r><w:t>Contact grace.hopper@example.com</w:t></w:r></w:p></w:hdr>`;
  const { parsed, readback } = await docx({
    "word/document.xml": doc, "docProps/core.xml": core, "docProps/app.xml": app,
    "word/myheader.xml": odd, "word/chunk.html": "<p>Ada</p>",
  });
  const c = parsed.meta.cleaned;
  for (const label of ["identifier", "category", "status", "template name", "hyperlink base path", "content control tags"]) assert.ok(c.propertiesCleared.includes(label), label);
  assert.ok(c.unread.includes("imported HTML or RTF chunks"));
  assert.equal(c.hiddenText, 1);
  const all = (await Promise.all(["docProps/core.xml", "docProps/app.xml", "word/document.xml", "word/myheader.xml"].map((p) => readback.file(p).async("string")))).join("");
  assert.doesNotMatch(all, /Ada Lovelace file|HR Ada|alovelace|ada\.lovelace|grace\.hopper/);
});

test("held item: names after a title or a hand-off phrase are found in free text", () => {
  const names = (t) => scanText(t).filter((s) => s.detectorId === "person_name").map((s) => s.value);
  assert.deepEqual(names("Covers for Mary Seacole on Fridays."), ["Mary Seacole"]);
  assert.deepEqual(names("Referred by Dr Jenner."), ["Jenner"]);
  assert.deepEqual(names("Ms. Ada Lovelace called"), ["Ada Lovelace"]);
  assert.deepEqual(names("Reports to The Board"), []);
});

// Pre-merge review of the fix pass (2026-12-09): the new hints must not mangle ordinary columns.
test("Review: role words name a person column only on their own", () => {
  const detection = detectColumns(table(
    ["Student ID", "Participant Score", "StudentID", "Instructor Status", "Person Hours", "Teacher Rating", "Student", "Trainee"],
    [["10023", "87", "10023", "Active", "12", "4", "ada lovelace", "10023"], ["10024", "91", "10024", "Inactive", "8", "5", "grace hopper", "10024"]],
  ));
  for (const h of ["Student ID", "Participant Score", "StudentID", "Instructor Status", "Person Hours", "Teacher Rating", "Trainee"]) {
    assert.notEqual(topOf(detection, h), "person_name", h);
  }
  assert.equal(topOf(detection, "Student"), "person_name");
});

test("Review: business headers are not renamed by default", () => {
  const headers = ["Ship Mode", "Order Priority", "Payment Method", "Ship Via", "Fiscal Quarter", "Line Item", "Gross Margin", "Market Share", "Shelf Life", "Profit Margin"];
  const detection = detectColumns(table(headers, [headers.map(() => "x")]));
  assert.ok(detection.filter((d) => d.mode === "header").every((d) => d.suggested === "keep"));
});

test("Review: Contact ID is not a phone, BirthPlace and Rebirth Count are not birth dates", () => {
  const detection = detectColumns(table(
    ["Contact ID", "Contact", "BirthPlace", "Rebirth Count", "DateOfBirth", "Birthdate"],
    [["4155550177", "4155550177", "London", "3", "1985-12-10", "1985-12-10"], ["4155550178", "4155550178", "Paris", "4", "1990-03-04", "1990-03-04"]],
  ));
  assert.notEqual(topOf(detection, "Contact ID"), "phone");
  assert.equal(topOf(detection, "Contact"), "phone");
  assert.notEqual(topOf(detection, "BirthPlace"), "dob");
  assert.notEqual(topOf(detection, "Rebirth Count"), "dob");
  assert.equal(topOf(detection, "DateOfBirth"), "dob");
  assert.equal(topOf(detection, "Birthdate"), "dob");
});

test("Review: a flagged column name never reaches a saved preset", async () => {
  const { makePresetFromPlan } = await import("../src/redactorium/lib/presets.js");
  const parsed = table(["Ada Lovelace", "Email"], [["x", "a@example.com"]]);
  const detection = detectColumns(parsed);
  const preset = makePresetFromPlan("p", planFrom(detection), detection);
  assert.ok(!JSON.stringify(preset).includes("Lovelace"));
});

test("Review: Account Owner and Team Member stay name columns", () => {
  const detection = detectColumns(table(["Account Owner", "Team Member"], [["Ada", "ada lovelace"], ["Grace", "grace hopper"]]));
  assert.equal(topOf(detection, "Account Owner"), "person_name");
  assert.equal(topOf(detection, "Team Member"), "person_name");
});

// Post-deploy check of a99ea4ae (2026-12-09): over-treatment found live.
test("Post-deploy: ZIP+4 is a ZIP, not an SSN", () => {
  const detection = detectColumns(table(["zip"], [["94107-1234"], ["10001-0001"], ["60614-2211"]]));
  assert.equal(topOf(detection, "zip"), "postal_us");
  assert.deepEqual(scanText("SSN 123-45-6789 and 123456789").map((s) => s.detectorId), ["ssn", "ssn"]);
});

test("Post-deploy: login and handle columns need handle-shaped values", () => {
  const detection = detectColumns(table(
    ["Last Login", "Login Count", "user_id", "Handle Time", "Account Name", "Username", "Login"],
    [["2026-12-01", "12", "10023", "3.5", "Acme", "ada_l", "grace.h"], ["2026-12-02", "7", "10024", "4.1", "Globex", "ghopper", "alan.t"]],
  ));
  for (const h of ["Last Login", "Login Count", "Handle Time", "Account Name"]) assert.notEqual(topOf(detection, h), "username", h);
  // Numeric user IDs are listed but kept by default.
  const uid = detection.find((d) => d.mode === "column" && d.header === "user_id");
  assert.equal(uid.top?.detectorId, "username");
  assert.equal(uid.suggested, "keep");
  assert.equal(topOf(detection, "Username"), "username");
  assert.equal(topOf(detection, "Login"), "username");
});

test("Post-deploy: FileName, Reach and run-together SKUs keep their values", () => {
  const detection = detectColumns(table(
    ["FileName", "Reach", "SKU", "NI Number", "Display Name"],
    [["report_final.pdf", "4155550177", "AB123456C", "AB123456C", "Ada Lovelace"], ["budget-2026.xlsx", "4155550178", "QQ123456A", "QQ123456A", "Grace Hopper"]],
  ));
  assert.notEqual(topOf(detection, "FileName"), "person_name");
  assert.notEqual(topOf(detection, "Reach"), "phone");
  assert.notEqual(topOf(detection, "SKU"), "uk_nino");
  assert.equal(topOf(detection, "NI Number"), "uk_nino");
  assert.equal(topOf(detection, "Display Name"), "person_name");
});

test("Post-deploy: a plain date column is listed but kept; a birth date is masked", () => {
  const detection = detectColumns(table(["Ship Date", "DOB"], [["2024-01-02", "1985-12-10"], ["2023-05-06", "1990-03-04"]]));
  const ship = detection.find((d) => d.mode === "column" && d.header === "Ship Date");
  const dob = detection.find((d) => d.mode === "column" && d.header === "DOB");
  assert.equal(ship.top?.detectorId, "dob");
  assert.equal(ship.suggested, "keep");
  assert.equal(dob.suggested, "generalize");
});

test("Post-recheck: type, status and notes columns of two capitalized words are listed but kept", () => {
  const vals = { "Staff Type": ["Full Time", "Part Time", "Full Time"], "Trainer Notes": ["Needs Review", "Good Progress", "Very Engaged"], "Candidate Status": ["Phone Screen", "Final Round", "Offer Made"], "Attendee": ["Ada Lovelace", "Grace Hopper", "Alan Turing"], "Col7": ["Ada Lovelace", "Grace Hopper", "Alan Turing"] };
  const H = Object.keys(vals);
  const detection = detectColumns(table(H, [0, 1, 2].map((i) => H.map((h) => vals[h][i]))));
  const col = (h) => detection.find((d) => d.mode === "column" && d.header === h);
  for (const h of ["Staff Type", "Trainer Notes", "Candidate Status"]) assert.equal(col(h).suggested, "keep", h);
  assert.equal(col("Attendee").suggested, "synthetic");
  assert.equal(col("Col7").suggested, "synthetic");
});

test("Post-recheck: a metric column that passes the NHS check is listed but kept", () => {
  const detection = detectColumns(table(["Reach", "NHS Number"], [["9434765919", "9434765919"], ["4010232137", "4010232137"]]));
  const col = (h) => detection.find((d) => d.mode === "column" && d.header === h);
  assert.equal(col("Reach").top?.detectorId, "nhs");
  assert.equal(col("Reach").suggested, "keep");
  assert.equal(col("NHS Number").suggested, "redact");
});
