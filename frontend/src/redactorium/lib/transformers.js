/**
 * Transformers — per-value rewriting rules.
 * All deterministic within a run given a seed + salt (for reproducibility
 * in the transformation log).
 *
 * Synthetic values are drawn from RFC-reserved / authority-designated ranges
 * (SafeSeed's approach) so outputs are auditable and provably fake.
 */

import { scanText, documentScanOptions } from "./textScan.js";
import { isIPv6, dateYear, verhoeffValid } from "./piiPatterns.js";
import { placeState, FICTIONAL_PLACES } from "./places.js";

// ---------- deterministic PRNG (mulberry32) ----------
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function newSyntheticSeed() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, "0")).join("");
}

// ---------- Keyed hashing (HMAC-SHA-256 via WebCrypto) ----------
// A plain SHA-256 of a Social Security number or a phone number can be reversed by hashing
// every possible value, which takes seconds. So the hash is keyed. With no key from the user,
// the key is random for this run and never stored: the same value still gets the same code
// everywhere in the file (and across a batch), but nobody can rebuild the codes from guesses.
// A key the user supplies makes the codes repeatable across runs; the record never holds it.
// One person, one code: case and spacing must not split a code ("Ada@Example.org" and
// "ada@example.org", "123-45-6789" and "123 45 6789"), so the value is normalized before it is
// keyed. Digit kinds lose their separators; everything is trimmed and lower-cased.
const DIGIT_KINDS = new Set(["ssn", "credit_card", "iban", "nhs", "aadhaar", "phone", "uk_nino"]);
export function canonical(value, detectorId) {
  const v = String(value).trim().toLowerCase();
  return DIGIT_KINDS.has(detectorId) ? v.replace(/[\s().-]/g, "") : v;
}
export async function makeHasher(userKey = "") {
  const keyBytes = userKey ? new TextEncoder().encode(String(userKey)) : crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const cache = new Map();
  const hash = async (value, detectorId) => {
    const v = canonical(value, detectorId);
    if (cache.has(v)) return cache.get(v);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(v));
    const hex = Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
    cache.set(v, hex);
    return hex;
  };
  hash.keyMode = userKey ? "user-supplied" : "random";
  return hash;
}

// ---------- Reserved / catalog data pools (SafeSeed-style) ----------
// The surnames are invented or plain words used as names nowhere (review, 2026-12-08: Blank,
// Stubbs, Sample, Proxy and Draft are real surnames, so they are gone).
const RESERVED_EMAIL_LOCALS = ["sample", "demo", "fixture", "example", "test"];
const RESERVED_EMAIL_DOMAINS = ["example.com", "example.org", "example.net"]; // RFC 2606
const RESERVED_NAMES_FIRST  = ["Alex", "Sam", "Robin", "Jamie", "Chris", "Taylor", "Morgan", "Casey", "Riley", "Reese", "Avery", "Blake", "Cameron", "Dakota", "Devon", "Emerson", "Finley", "Harper", "Hayden", "Jordan", "Kendall", "Logan", "Parker", "Quinn", "Rowan", "Sawyer", "Skyler", "Spencer", "Tatum", "Wren"];
const RESERVED_NAMES_LAST   = ["Testerson", "Testcase", "Fixture", "Placeholder", "Fakeley", "Notreal", "Notaperson", "Nominal", "Standwell", "Unrealton", "Example", "Specimen", "Mockford", "Dummyson", "Testworth", "Template", "Filler", "Fakerton", "Standin", "Sandbox", "Madeupson", "Pretendo", "Nullsen", "Fauxwell", "Mockington", "Sampleton", "Fixtor", "Dummington", "Stubbington", "Ersatz"];
const RESERVED_COMPANIES    = ["ACME Test Co.", "Example Holdings Ltd", "Placeholder Industries Inc.", "Sample Group AB", "Fixture Systems GmbH", "Not-Real Partners LLC"];
const RESERVED_JOB_TITLES   = ["Test Analyst", "Sample Coordinator", "Placeholder Manager", "Fixture Designer", "Draft Specialist", "Notional Consultant"];
const RESERVED_STREETS      = ["100 Example Way", "200 Sample Street", "300 Placeholder Rd", "400 Fixture Ave", "500 Notreal Ln"];
// RFC 5737 documentation IPv4 blocks
const DOC_V4_BASES = ["192.0.2.", "198.51.100.", "203.0.113."];
// RFC 3849 documentation IPv6
const DOC_V6_PREFIX = "2001:db8::";
// ISO/IEC test PANs (Stripe-published test cards — designated-test-only)
const TEST_CARDS = ["4242424242424242", "4000056655665556", "5555555555554444", "378282246310005", "6011111111111117"];
// 999 000 0000 to 999 999 9999 is the NHS test range, so a generated number with a valid check
// digit is never a real person's, and a file of many patients gets many distinct fakes.
function nhsTestNumber(rng) {
  for (;;) {
    const body = "999" + String(Math.floor(rng() * 1e6)).padStart(6, "0");
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(body[i]) * (10 - i);
    let check = 11 - (sum % 11);
    if (check === 11) check = 0;
    if (check === 10) continue;
    return body + check;
  }
}
// NANPA sets 555-0100 to 555-0199 aside for fiction in every area code. The area code comes
// from codes in service, so the number reads as a US number, and the format has no leading
// "+", so a spreadsheet never mistakes it for a formula. About 25,000 distinct fakes.
export const FAKE_PHONE_AREAS = [201, 202, 203, 205, 206, 207, 208, 209, 210, 212, 213, 214, 215, 216, 217, 218, 219, 224, 225, 228, 229, 231, 234, 239, 240, 248, 251, 252, 253, 254, 256, 260, 262, 267, 269, 270, 276, 281, 301, 302, 303, 304, 305, 307, 308, 309, 310, 312, 313, 314, 315, 316, 317, 318, 319, 320, 321, 323, 325, 330, 334, 336, 337, 339, 347, 352, 360, 361, 385, 386, 401, 402, 404, 405, 406, 407, 408, 409, 410, 412, 413, 414, 415, 417, 419, 423, 424, 425, 432, 434, 435, 440, 443, 469, 470, 475, 478, 479, 480, 484, 501, 502, 503, 504, 505, 507, 508, 509, 510, 512, 513, 515, 516, 517, 518, 520, 530, 540, 541, 551, 559, 561, 562, 563, 567, 570, 571, 573, 574, 575, 580, 585, 586, 601, 602, 603, 605, 606, 607, 608, 609, 610, 612, 614, 615, 616, 617, 618, 619, 620, 623, 626, 630, 631, 636, 641, 646, 650, 651, 660, 661, 662, 678, 682, 701, 702, 703, 704, 706, 707, 708, 712, 713, 714, 715, 716, 717, 718, 719, 720, 724, 727, 731, 732, 734, 740, 754, 757, 760, 763, 765, 770, 772, 773, 774, 775, 781, 785, 786, 801, 802, 803, 804, 805, 806, 808, 810, 812, 813, 814, 815, 816, 817, 818, 828, 830, 831, 832, 843, 845, 847, 848, 850, 856, 857, 858, 859, 860, 862, 863, 864, 865, 870, 901, 903, 904, 906, 907, 908, 909, 910, 912, 913, 914, 915, 916, 917, 918, 919, 920, 925, 928, 931, 936, 937, 940, 941, 949, 951, 952, 954, 956, 970, 971, 972, 973, 978, 979, 980, 985, 989];
const FICTITIOUS_PHONE = (rng) => {
  const n = 100 + Math.floor(rng() * 100); // 555-01xx
  const area = FAKE_PHONE_AREAS[Math.floor(rng() * FAKE_PHONE_AREAS.length)];
  return `(${area}) 555-0${String(n).padStart(3, "0")}`;
};
// A birth date of an adult (born 1945 to 2004), any day of the year. Made up, not reserved:
// it only identifies someone alongside other details, which the other treatments change.
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const fakeBirthDate = (rng) => {
  const y = 1945 + Math.floor(rng() * 60);
  const m = Math.floor(rng() * 12);
  const leap = m === 1 && y % 4 === 0 ? 1 : 0;
  const d = 1 + Math.floor(rng() * (DAYS_IN_MONTH[m] + leap));
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};
// Aadhaar numbers for people never start with 0 or 1, so a zero-led number with a valid
// Verhoeff check digit has the right shape and still belongs to no one.
const fakeAadhaar = (rng) => {
  const body = "0" + String(Math.floor(rng() * 1e10)).padStart(10, "0");
  let check = 0;
  while (!verhoeffValid(body + check)) check++;
  const d = body + check;
  return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8)}`;
};
// ZZ is not one of the UK's postcode areas, so a postcode-shaped value under it is no one's
// address. ZZ99 is left out: the NHS uses it for its own pseudo-postcodes.
const POSTCODE_LETTERS = "ABDEFGHJLNPQRSTUWXYZ";
const fakeUkPostcode = (rng) => {
  const district = 1 + Math.floor(rng() * 98);
  const pick = () => POSTCODE_LETTERS[Math.floor(rng() * POSTCODE_LETTERS.length)];
  return `ZZ${district} ${Math.floor(rng() * 10)}${pick()}${pick()}`;
};

// ---------- Per-detector synthetic swap ----------
export function synthetic(detectorId, rng) {
  switch (detectorId) {
    case "email": {
      const local = RESERVED_EMAIL_LOCALS[Math.floor(rng() * RESERVED_EMAIL_LOCALS.length)];
      const dom   = RESERVED_EMAIL_DOMAINS[Math.floor(rng() * RESERVED_EMAIL_DOMAINS.length)];
      const salt  = Math.floor(rng() * 1e6).toString().padStart(6, "0");
      return `${local}.${salt}@${dom}`;
    }
    case "phone": return FICTITIOUS_PHONE(rng);
    case "person_name": {
      const f = RESERVED_NAMES_FIRST[Math.floor(rng() * RESERVED_NAMES_FIRST.length)];
      const l = RESERVED_NAMES_LAST[Math.floor(rng() * RESERVED_NAMES_LAST.length)];
      return `${f} ${l}`;
    }
    case "company":  return RESERVED_COMPANIES[Math.floor(rng() * RESERVED_COMPANIES.length)];
    case "job_title":return RESERVED_JOB_TITLES[Math.floor(rng() * RESERVED_JOB_TITLES.length)];
    case "address_street": return RESERVED_STREETS[Math.floor(rng() * RESERVED_STREETS.length)];
    case "place_us": return FICTIONAL_PLACES[Math.floor(rng() * FICTIONAL_PLACES.length)];
    case "ipv4": return DOC_V4_BASES[Math.floor(rng() * 3)] + (1 + Math.floor(rng() * 253));
    case "ipv6": {
      const g = () => Math.floor(rng() * 65536).toString(16);
      return `${DOC_V6_PREFIX}${g()}:${g()}:${g()}`;
    }
    case "mac":  {
      // 00-00-5E-00-53-00 to -FF is the block RFC 7042 keeps for documentation. Locally
      // administered addresses (02:...) are what phones and virtual machines make up for
      // themselves, so they are not safe.
      const oct = Math.floor(rng() * 256).toString(16).padStart(2, "0");
      return `00:00:5e:00:53:${oct}`;
    }
    case "url":  return `https://example.com/${Math.floor(rng() * 1e6).toString(36)}`;
    case "credit_card": return TEST_CARDS[Math.floor(rng() * TEST_CARDS.length)];
    case "iban": {
      // The example numbers the SWIFT IBAN registry publishes. Widely known as examples, but
      // their bank codes are real, so they are documentation values, not a reserved range.
      const testIbans = ["GB82WEST12345698765432", "DE89370400440532013000", "FR1420041010050500013M02606"];
      return testIbans[Math.floor(rng() * testIbans.length)];
    }
    case "ssn": {
      // Use format-only, SSA-invalid components. Area 000 is never issued.
      const g = 10 + Math.floor(rng() * 89);
      const s = 1 + Math.floor(rng() * 9998);
      return `000-${String(g).padStart(2, "0")}-${String(s).padStart(4, "0")}`;
    }
    // Shaped like a document number. No issuer reserves a test range for these, so the zero-led
    // shape makes a collision unlikely but cannot rule it out; the fake-value notes say so.
    case "passport": return `X00${String(Math.floor(rng() * 1e6)).padStart(6, "0")}`;
    case "us_dl":    return `Z00${String(Math.floor(rng() * 1e6)).padStart(6, "0")}`;
    case "nhs":      return nhsTestNumber(rng);
    case "aadhaar":  return fakeAadhaar(rng);
    // 00001-00500: the lowest ZIP in use is 00501, so nothing below it can be real.
    case "postal_us": return String(1 + Math.floor(rng() * 500)).padStart(5, "0");
    case "postal_uk": return fakeUkPostcode(rng);
    case "dob": return fakeBirthDate(rng);
    case "uk_nino": {
      // HMRC never issues a number starting with Q, and uses QQ in its own examples.
      const dd = () => String(Math.floor(rng() * 100)).padStart(2, "0");
      return `QQ ${dd()} ${dd()} ${dd()} ${"ABCD"[Math.floor(rng() * 4)]}`;
    }
    // 0, 0 is open sea off West Africa: a point on a map where nobody lives.
    case "geo_coord": return "0.0000";
    case "username": return `test-user-${Math.floor(rng() * 36 ** 6).toString(36).padStart(6, "0")}`;
    default: return "SYNTHETIC_VALUE";
  }
}

// ---------- Generalization ----------
function maskPhone(v) {
  const total = (v.match(/\d/g) || []).length;
  let seen = 0;
  return v.replace(/\d/g, (d) => (++seen > total - 7 ? "*" : d));
}
export function generalize(value, detectorId) {
  const v = String(value ?? "");
  switch (detectorId) {
    case "place_us": return placeState(v) || redact(v);
    case "dob": {
      const year = dateYear(v) || (v.match(/\b(1[89]\d\d|20\d\d)\b/) || [])[1];
      return year ? String(year) : redact(v);
    }
    case "postal_us": return v.slice(0, 3) + "**"; // first 3 digits only
    case "postal_uk": {
      const m = v.match(/^([A-Z]{1,2}\d[A-Z\d]?)/i);
      return m ? m[1].toUpperCase() : v[0] + "***";
    }
    case "ipv4":
    case "ipv6": {
      // Keep the network, drop the host: IPv4 keeps its first two parts (/16), IPv6 its
      // first two groups (/32, a provider's block; /48 is one site, often one household).
      // A value that is neither is redacted, never passed through.
      const s = v.trim();
      const p4 = s.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}(?::\d{1,5})?$/);
      if (p4) return `${p4[1]}.${p4[2]}.0.0/16`;
      if (isIPv6(s)) {
        const [head, tail = ""] = s.split("::");
        const groups = head ? head.split(":") : [];
        const tailGroups = tail ? tail.split(":") : [];
        const full = [...groups, ...Array(Math.max(0, 8 - groups.length - tailGroups.length)).fill("0"), ...tailGroups];
        return `${full.slice(0, 2).map((g) => g || "0").join(":")}::/32`;
      }
      return redact(v);
    }
    case "credit_card": {
      // First six and last four is the PCI display rule, and only for a full-length number.
      const digits = v.replace(/\D/g, "");
      return digits.length >= 13 ? `${digits.slice(0, 6)}******${digits.slice(-4)}` : "*".repeat(Math.max(4, digits.length));
    }
    case "iban": {
      const s = v.replace(/\s/g, "");
      return s.length >= 15 ? s.slice(0, 4) + "****" + s.slice(-4) : "*".repeat(Math.max(4, s.length));
    }
    case "ssn": {
      const digits = v.replace(/\D/g, "");
      return `***-**-${digits.length === 9 ? digits.slice(-4) : "****"}`;
    }
    case "nhs": {
      const digits = v.replace(/\D/g, "");
      return `*** *** ${digits.slice(-4)}`;
    }
    case "email": {
      const [l, d] = v.split("@");
      if (!d) return "***";
      return "***@" + d;
    }
    case "phone": {
      // Keep the start (the country and area code, roughly where) and hide the last seven
      // digits, the part that identifies the line. The number keeps its own punctuation.
      // A cell holding two numbers, or a number and an extension, masks each number found;
      // a cell of text with no number found in it is redacted.
      const s = v.trim();
      if (/^\+?[\d\s().-]+$/.test(s) && (s.match(/\d/g) || []).length <= 15) return maskPhone(v);
      const spans = scanText(v).filter((sp) => sp.detectorId === "phone");
      if (!spans.length) return redact(v);
      let out = "", last = 0;
      for (const sp of spans) { out += v.slice(last, sp.start) + maskPhone(sp.value); last = sp.end; }
      return out + v.slice(last);
    }
    case "uk_nino": {
      const s = v.replace(/\s/g, "").toUpperCase();
      return s.length === 9 ? `${s.slice(0, 2)} ** ** ** *` : redact(v);
    }
    case "geo_coord": {
      // One decimal place is about 11 km: the town, not the house.
      const nums = v.match(/-?\d+(?:\.\d+)?/g);
      return nums ? nums.map((n) => (Math.round(parseFloat(n) * 10) / 10).toFixed(1)).join(", ") : redact(v);
    }
    case "person_name": {
      const parts = v.split(/\s+/);
      return parts.map(p => (p[0] || "") + ".").join(" ");
    }
    case "address_street": {
      const m = v.match(/\b(street|st|road|rd|ave|avenue|blvd|boulevard|lane|ln|drive|dr|court|ct|way|place|pl)\b/i);
      return m ? "*** " + m[0] : "***";
    }
    case "company": {
      const m = v.match(/\b(Inc\.?|LLC|Ltd\.?|GmbH|AS|AB|SA|SAS|BV|PLC|Co\.?|Corp\.?)\b/i);
      return m ? "*** " + m[0] : "*** Co.";
    }
    case "job_title": {
      const seniority = /(Senior|Junior|Lead|Head|Chief|VP|Director)/i.exec(v);
      return seniority ? seniority[0] : redact(v);
    }
    default: {
      // Generic generalization: keep first char + length bucket
      if (v.length === 0) return "";
      return v[0] + "*".repeat(Math.min(6, Math.max(1, v.length - 1)));
    }
  }
}

// ---------- Redaction ----------
export function redact(value, style = "block") {
  const v = String(value ?? "");
  if (!v) return v;
  if (style === "block") return "[REDACTED]";
  if (style === "stars") return "*".repeat(Math.min(12, Math.max(3, v.length)));
  return "[REDACTED]";
}

// Two different people must never share a fake, or a join (or a unique email column) merges
// them, so a clash is redrawn. A few kinds come from a short published list (test cards, test
// IBANs, the one NHS test number) and repeat once the list runs out.
const REDRAWS = 64;
// Kinds whose fake can take a suffix and still read as one of its kind: a name gets a middle
// initial, the others a number. So two people never share a fake however long the file.
const SUFFIXED = new Set(["person_name", "company", "job_title", "address_street", "place_us"]);
function freshFake(detectorId, ctx) {
  let used = ctx.used.get(detectorId);
  if (!used) { used = new Set(); ctx.used.set(detectorId, used); }
  let fake = synthetic(detectorId, ctx.rng);
  for (let i = 0; i < REDRAWS && used.has(fake); i++) fake = synthetic(detectorId, ctx.rng);
  if (used.has(fake)) {
    if (SUFFIXED.has(detectorId)) {
      const base = fake;
      for (let n = 1; used.has(fake); n++) {
        fake = detectorId === "place_us" ? base.replace(",", ` ${n + 1},`)
          : detectorId === "person_name" && n <= 26 && base.includes(" ")
          ? base.replace(" ", ` ${String.fromCharCode(64 + n)}. `)
          : `${base} ${n + 1}`;
      }
    } else {
      // The published pools (test cards, test IBANs) are what they are; the record says so.
      if (!ctx.reused) ctx.reused = new Set();
      ctx.reused.add(detectorId);
    }
  }
  used.add(fake);
  return fake;
}

// ---------- One value, one treatment ----------
async function treat(value, detectorId, plan, ctx) {
  switch (plan.transform) {
    case "hash": return ctx.hash(value, detectorId);
    case "redact": return redact(value, plan.redactStyle || "block");
    case "generalize": return generalize(value, detectorId);
    case "synthetic": {
      // One fake per real value within a run, so the same customer in two rows (or two files
      // of a batch) is still one customer, and joins between them keep working.
      const key = `${detectorId}\u0000${canonical(value, detectorId)}`;
      if (!ctx.fakes.has(key)) ctx.fakes.set(key, freshFake(detectorId, ctx));
      return ctx.fakes.get(key);
    }
    default: return value;
  }
}

export const renamedHeader = (index) => `column_${index + 1}`;

/**
 * Apply the reviewed plan (one entry per findings row, see detector.js).
 *   mode "column": the treatment rewrites every non-empty cell in the column.
 *   mode "text":   the treatment rewrites only the matched characters of its kind; the rest
 *                  of each sentence, line, or cell is left exactly as it was.
 * options: { salt, seed, hasher, fakes, extra } — `hasher` (from makeHasher) and `fakes` (a Map)
 * let a batch share one key and one set of fakes; `extra` must be the custom rules detection ran with.
 * Returns { headers, rows, stats, edits, hashKey }. `edits` (documents only) lists, per row,
 * the replaced character ranges, so the Word writer can keep the formatting around them.
 */
export async function applyTransformations(parsed, columnPlan, options = {}) {
  const { headers, rows } = parsed;
  const hash = options.hasher || await makeHasher(options.salt || "");
  const extra = options.extra || [];
  const scanOptions = documentScanOptions(parsed, extra);
  const fakes = options.fakes || new Map();
  // A later file of a batch must not replay the first file's draws (every one of them would
  // clash), so its stream also depends on how many fakes the batch has handed out so far.
  const rng = makeRng(hashSeed((options.seed || newSyntheticSeed()) + (fakes.size ? `\u0000${fakes.size}` : "")));
  // Fakes an earlier file of the batch handed out count as taken.
  const used = new Map();
  for (const [k, fake] of fakes) {
    const id = k.slice(0, k.indexOf("\u0000"));
    if (!used.has(id)) used.set(id, new Set());
    used.get(id).add(fake);
  }
  const ctx = { hash, rng, fakes, used, reused: new Set() };

  // Examples are captured from the actual run, including its RNG and key.
  // They're transient UI data and never passed into the JSON record.
  const examples = columnPlan.map(() => null);
  const outRows = rows.map((r) => [...r]);
  const stats = columnPlan.map((c) => ({
    key: c.key, index: c.index, header: c.header, mode: c.mode || "column",
    detectorId: c.detectorId || null, transform: c.transform, sampled: 0, changed: 0,
  }));
  const isDocument = parsed.kind === "text" || parsed.kind === "docx-structured";
  const edits = isDocument ? rows.map(() => []) : null;

  // Column names that hold personal data: anything but Keep renames the column to a number.
  const outHeaders = [...headers];
  columnPlan.forEach((plan, ci) => {
    if (plan.mode !== "header") return;
    stats[ci].sampled = 1;
    const label = headers[plan.index];
    examples[ci] = { before: label, after: label };
    if (plan.transform === "keep") return;
    let name = renamedHeader(plan.index);
    for (let n = headers.length + 1; outHeaders.includes(name); n++) name = "column_" + n;
    outHeaders[plan.index] = name;
    stats[ci].outputHeader = name;
    examples[ci].after = name;
    stats[ci].changed = 1;
  });

  // Whole-cell columns.
  for (let ci = 0; ci < columnPlan.length; ci++) {
    const plan = columnPlan[ci];
    if ((plan.mode || "column") !== "column") continue;
    for (let ri = 0; ri < outRows.length; ri++) {
      const original = outRows[ri][plan.index];
      if (original === undefined || original === null || String(original).trim() === "") continue;
      stats[ci].sampled++;
      const next = plan.transform === "keep" ? original : await treat(original, plan.detectorId, plan, ctx);
      examples[ci] ??= { before: original, after: next, row: ri };
      if (next !== original) stats[ci].changed++;
      outRows[ri][plan.index] = next;
    }
  }

  // Free text: rewrite the matched spans only.
  const textColumns = new Map(); // column index -> Map(detectorId -> plan row)
  columnPlan.forEach((plan, i) => {
    if (plan.mode !== "text" || !plan.detectorId) return;
    if (!textColumns.has(plan.index)) textColumns.set(plan.index, new Map());
    textColumns.get(plan.index).set(plan.detectorId, i);
  });
  for (const [col, byKind] of textColumns) {
    // A whole-column replacement already removes the original value. Do not scan
    // newly generated fakes; if the column is kept, its text findings still apply.
    if (columnPlan.some(p => (p.mode || "column") === "column" && p.index === col && ["redact", "hash", "synthetic"].includes(p.transform))) continue;
    const optionsForColumn = { ...scanOptions, nhsColumn: columnPlan.some(p => p.index === col && p.mode === "column" && p.detectorId === "nhs") };
    for (let ri = 0; ri < outRows.length; ri++) {
      const cell = outRows[ri][col];
      if (cell === undefined || cell === null || cell === "") continue;
      const text = String(cell);
      const replacements = [];
      for (const span of scanText(text, optionsForColumn)) {
        const i = byKind.get(span.detectorId);
        if (i === undefined) continue; // detection scanned every row with the same rules
        stats[i].sampled++;
        const plan = columnPlan[i];
        const next = plan.transform === "keep" ? span.value : String(await treat(span.value, span.detectorId, plan, ctx));
        examples[i] ??= { before: span.value, after: next, row: ri };
        if (next === span.value) continue;
        stats[i].changed++;
        replacements.push({ start: span.start, end: span.end, text: next });
      }
      if (!replacements.length) continue;
      let out = "";
      let last = 0;
      for (const r of replacements) { out += text.slice(last, r.start) + r.text; last = r.end; }
      outRows[ri][col] = out + text.slice(last);
      if (edits) edits[ri].push(...replacements);
    }
  }

  for (const [i, p] of columnPlan.entries()) {
    if (p.mode === "column" && examples[i]) examples[i].after = outRows[examples[i].row][p.index];
  }
  return { headers: outHeaders, rows: outRows, stats, edits, examples, hashKey: hash.keyMode, reused: [...ctx.reused].sort() };
}
