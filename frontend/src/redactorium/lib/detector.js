import { DETECTORS } from "./piiPatterns.js";
import { summarizeSpans, documentScanOptions, scanText, looksLikeName } from "./textScan.js";

// "StudentName", "dateOfBirth" and "first_name" read as words, so the column hints see
// Student Name, date Of Birth and first name.
export const headerWords = (header) => String(header ?? "")
  .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
  .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2")
  .replace(/[_.]+/g, " ");

/**
 * detectColumns
 *   Given a parsed file ({ kind, headers, rows }), return the findings the review table shows:
 *   one row per decision the reader makes.
 *
 *   A spreadsheet column whose cells ARE personal data (every cell an email address, a phone
 *   number, a name) is one "column" row: its treatment rewrites every cell in the column.
 *
 *   Free text is different: the personal data sits inside sentences. A document (PDF, Word,
 *   text, log) and any spreadsheet column with no whole-cell match are scanned inside the text
 *   instead, and each kind found there (email addresses, phone numbers, ...) becomes its own
 *   "text" row. Its treatment rewrites only the matched characters.
 *
 *   opts.customDetectors — compiled custom rules (customRules.js), appended to both passes.
 */
export function detectColumns(parsed, opts = {}) {
  const { headers, rows } = parsed;
  const isDocument = parsed.kind === "text" || parsed.kind === "docx-structured";
  const sampleLimit = opts.sampleLimit ?? 500;
  const sample = rows.slice(0, sampleLimit);
  const custom = opts.customDetectors || [];
  const allDetectors = [...DETECTORS, ...custom];
  const extra = custom.filter((d) => d.find);
  const scanOptions = documentScanOptions(parsed, extra);
  const byId = new Map(allDetectors.map((d) => [d.id, d]));
  const out = [];

  // A header row can hold personal data too (a sign-up sheet with one column per person).
  // Each header that does gets its own finding, first. A matched pattern (an email, a phone)
  // defaults to a numbered name; two capitalized words are only a guess ("Ship Mode" reads the
  // same as "Ada Lovelace"), so that row is shown for the reader to decide and kept by default.
  if (!isDocument && !parsed.meta?.headerless) {
    headers.forEach((header, idx) => {
      const top = headerFinding(header, extra, byId);
      if (!top) return;
      out.push({
        key: `head:${idx}`, mode: "header", index: idx, header, sampled: 1,
        containsPII: true, top, findings: [top], suggested: top.guess ? "keep" : "redact",
      });
    });
  }

  headers.forEach((header, idx) => {
    const column = isDocument ? null : columnVerdict(sample, idx, header, allDetectors);

    // Look inside the text. Every row, not a sample: a kind that first appears in row 2,000 is
    // still a kind the reader must decide about, and an undecided kind would pass through.
    const texts = rows.map((r) => (r[idx] === undefined || r[idx] === null ? "" : String(r[idx])));
    const nonEmpty = texts.filter((t) => t.trim() !== "").length;
    // A checksum-valid NHS span wins over a phone-shaped match. A different
    // number elsewhere in the same cell still needs its own decision.
    const kinds = summarizeSpans(texts, { ...scanOptions, nhsColumn: column?.top?.detectorId === "nhs" });
    const sensitive = !isDocument && /\b(gender|ethnicity|diagnosis|salary)\b/i.test(headerWords(header));
    // A free-text header alone must not hide stronger evidence inside its values.
    // Retain direct field hints (e.g. Name), even for unfamiliar name formats.
    const proseHeader = /\b(notes?|comments?|messages?|details?|description|text)\b/i.test(header);
    const wholeColumn = column?.top && (column.top.hits > 0 || !proseHeader || kinds.length === 0);
    if (wholeColumn) {
      out.push({ ...column, sensitive, key: `col:${idx}`, mode: "column", suggested: defaultTransformFor(column.top) });
    }
    if (sensitive && !wholeColumn) {
      out.push({ ...column, sensitive, key: `col:${idx}`, mode: "column", suggested: "keep" });
    }
    if (kinds.length) {
      for (const k of kinds) {
        if (wholeColumn && k.detectorId === column.top.detectorId) continue;
        const det = byId.get(k.detectorId) || {};
        const top = {
          detectorId: k.detectorId,
          name: det.name || k.detectorId,
          category: det.category || "custom",
          tier: det.tier || "heuristic",
          citation: det.citation || "",
          confidence: k.confidence,
          matchRate: nonEmpty ? k.texts / nonEmpty : 0,
          hits: k.matches,
          matches: k.matches,
          sampled: nonEmpty,
          headerHit: false,
          examples: k.examples,
          isCustom: !!det._custom,
        };
        out.push({
          key: `text:${idx}:${k.detectorId}`,
          mode: "text",
          index: idx,
          header,
          sampled: nonEmpty,
          containsPII: true,
          top,
          findings: [top],
          suggested: defaultTextTransformFor(k.detectorId),
        });
      }
      return;
    }
    if (wholeColumn || sensitive) return;

    // Nothing found. A spreadsheet column still gets a row, so the reader can redact it by
    // hand; a document with nothing found has nothing to decide.
    out.push({
      key: `${isDocument ? "text" : "col"}:${idx}`,
      mode: isDocument ? "text" : "column",
      index: idx,
      header,
      sampled: nonEmpty,
      containsPII: false,
      top: null,
      findings: [],
      suggested: "keep",
      empty: isDocument,
    });
  });
  return out;
}

// Field words that make a header a label, not a person ("Start Date", "Course Title").
const FIELD_WORD = /\b(?:date|time|day|week|month|year|id|no|number|code|total|count|sum|status|type|kind|amount|score|grade|mark|result|value|price|cost|fee|qty|quantity|category|group|team|site|region|country|state|zip|postcode|city|town|address|street|email|phone|mobile|notes?|comments?|course|class|session|module|lesson|level|unit|section|description|location|source|channel|reason|rating|first|last|full|middle|given|family|title|name|names|role|start|end|due|created|updated|modified|owner|account|user|login|key|ref|reference|version|language|currency|percent|rate|hours?|minutes?|duration|attendance|present|absent|pass|fail|total|average|min|max|yes|no)\b/i;

function headerFinding(header, extra, byId) {
  const text = String(header ?? "").trim();
  if (!text) return null;
  const spans = scanText(text, { extra });
  let detectorId = spans[0]?.detectorId || null;
  let score = spans[0]?.score || 0;
  let guess = false;
  if (!detectorId && looksLikeName(text) && !FIELD_WORD.test(headerWords(text))) {
    detectorId = "person_name";
    score = 0.3;
    guess = true;
  }
  if (!detectorId) return null;
  const det = byId.get(detectorId) || {};
  return {
    detectorId,
    name: det.name || detectorId,
    category: det.category || "custom",
    tier: det.tier || "heuristic",
    citation: guess
      ? "The column name reads like a name. If it is a person, rename it to a number."
      : "Personal data in the column name itself. Renaming it to a number removes it.",
    guess,
    confidence: score,
    matchRate: 1,
    hits: Math.max(1, spans.length),
    matches: Math.max(1, spans.length),
    sampled: 1,
    headerHit: false,
    examples: [],
    isCustom: !!det._custom,
  };
}

// The whole-cell pass: what share of the column's cells match each detector outright.
function columnVerdict(sample, idx, header, allDetectors) {
  const values = [];
  for (const row of sample) {
    const v = row[idx];
    if (v !== undefined && v !== null && String(v).trim() !== "") values.push(String(v).trim());
  }
  const nonEmpty = values.length;
  const findings = [];
  const words = headerWords(header);
  // A "Student" column of numbers or codes (S-10023) holds IDs, not names.
  const mostlyWords = values.filter((v) => /\p{L}{2,}/u.test(v)).length * 2 > nonEmpty;
  if (nonEmpty) {
    for (const det of allDetectors) {
      let hits = 0;
      let scoreSum = 0;
      const examples = [];
      let headerHit = det.columnHint && (det.columnHint.test(header) || det.columnHint.test(words));
      // Some hints mean something else beside certain words ("Last Login", "File Name").
      if (headerHit && det.hintVeto && det.hintVeto.test(words)) headerHit = false;
      // A role word (Student, Participant) names a person column only on its own: "Student ID"
      // and "Participant Score" are fields about the person, and their values are not names.
      if (!headerHit && det.roleHint && det.roleHint.test(words) && !FIELD_WORD.test(words.replace(det.roleHint, " ")) && mostlyWords) headerHit = true;
      // "Contact" lets bare digits count as a phone, but not in "Contact ID" or "Contact No".
      const weakHit = !headerHit && det.weakHint && det.weakHint.test(words) && !(det.weakVeto && det.weakVeto.test(words));
      for (const v of values) {
        const s = det.test(v);
        if (s > 0) {
          // Some shapes count only in a column named for them: a bare run of digits is a phone
          // number in a phone column and an order or customer number anywhere else.
          if (!headerHit && det.hintOnly && det.hintOnly(v) && !(weakHit && det.weakHintOnly?.(v))) continue;
          hits++; scoreSum += s;
          if (examples.length < 3) examples.push(v);
        }
      }
      const matchRate = hits / nonEmpty;
      const boost = headerHit ? (det.columnHintBoost ?? 0.15) : 0;
      if (matchRate < 0.35 && !headerHit) continue;
      if (det.needsHint && !headerHit) continue; // a weak shape (five digits, C100000) counts only in a column named for it
      // Some kinds need a value of the right shape: a "User ID" of numbers may still be a key to
      // one person, so it is listed for the reader to decide, and kept by default.
      // A plain date column ("Ship Date", "Last Login") may or may not be a birth date: without
      // a label that says so, it is listed for the reader to decide, and kept by default.
      // Values that only look like the kind under a header that names something else ("Staff
      // Type" of "Full Time", a "Reach" of ten digits) are listed and kept by default.
      const guess = !!(!hits || (det.guessWithoutHint && !headerHit) ||
        (!headerHit && det.fieldWordGuess && FIELD_WORD.test(words)) ||
        (!headerHit && det.guessIfHeader && det.guessIfHeader.test(words)));
      // A matching header counts even when no value matches: a "phone" column in a format the
      // pattern does not know is still a phone column, and missing it costs more than a false flag.
      const avgValueScore = hits ? scoreSum / hits : 0;
      const columnConfidence = guess ? 0.3 : Math.min(0.99, (avgValueScore || det.base) * (0.35 + 0.65 * matchRate) + boost);
      findings.push({
        detectorId: det.id,
        name: det.name,
        category: det.category,
        tier: det.tier,
        citation: guess ? det.guessCitation || det.citation : det.citation,
        guess,
        hits,
        sampled: nonEmpty,
        matchRate,
        confidence: Number(columnConfidence.toFixed(3)),
        headerHit: !!headerHit,
        examples,
        isCustom: !!det._custom,
      });
    }
  }
  findings.sort((a, b) => b.confidence - a.confidence);
  const top = findings[0] || null;
  return { index: idx, header, sampled: nonEmpty, containsPII: !!top, top, findings };
}

function defaultTransformFor(finding) {
  if (finding.guess) return "keep";
  if (finding.isCustom) return "redact";
  switch (finding.detectorId) {
    case "email":
    case "phone":
    case "person_name":
    case "url":
    case "mac":
      return "synthetic";
    case "credit_card":
    case "iban":
    case "ssn":
    case "passport":
    case "us_dl":
    case "nhs":
    case "aadhaar":
    case "uk_nino":
      return "redact";
    case "username":
      return "hash";
    case "geo_coord":
      return "generalize";
    case "dob":
    case "postal_us":
    case "postal_uk":
    case "ipv4":
    case "ipv6":
      return "generalize";
    case "address_street":
    case "place_us":
      return "redact";
    case "company":
    case "job_title":
      return "generalize";
    default:
      return finding.confidence > 0.7 ? "redact" : "keep";
  }
}

// Inside prose the plain default is to take the value out. Network addresses keep their
// network, which is usually what a support log needs.
function defaultTextTransformFor(detectorId) {
  return detectorId === "ipv4" || detectorId === "ipv6" ? "generalize" : "redact";
}
