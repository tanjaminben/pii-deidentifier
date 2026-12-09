// The fake-value notes the page shows must match what the tool makes (Ben, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DETECTORS, aadhaarValid, verhoeffValid } from "../src/redactorium/lib/piiPatterns.js";
import { synthetic, makeRng, FAKE_PHONE_AREAS } from "../src/redactorium/lib/transformers.js";
import { KIND_INFO, FAKE_LEVELS, levelFor, confidenceWord } from "../src/redactorium/lib/fakeInfo.js";

const draws = (id, n = 400) => { const rng = makeRng(11); return Array.from({ length: n }, () => synthetic(id, rng)); };
const detector = Object.fromEntries(DETECTORS.map((d) => [d.id, d]));

test("every built-in detector has notes and a known level", () => {
  for (const d of DETECTORS) {
    const info = KIND_INFO[d.id];
    assert.ok(info, d.id);
    assert.ok(FAKE_LEVELS[info.level], `${d.id} level`);
    assert.ok(info.fake && info.misses, d.id);
    assert.equal(levelFor(d.id).id, info.level);
  }
  assert.equal(Object.keys(KIND_INFO).length, DETECTORS.length, "no notes for detectors that do not exist");
});

test("fake phones are 555-01xx in an area code from the list, with no leading +", () => {
  for (const v of draws("phone")) {
    const m = v.match(/^\((\d{3})\) 555-01(\d{2})$/);
    assert.ok(m, v);
    assert.ok(FAKE_PHONE_AREAS.includes(Number(m[1])), v);
  }
  assert.equal(new Set(FAKE_PHONE_AREAS).size, FAKE_PHONE_AREAS.length);
  for (const a of FAKE_PHONE_AREAS) {
    assert.ok(a >= 201 && a <= 989 && Math.floor(a / 10) % 10 !== 9 && a % 100 !== 11, String(a));
  }
});

test("fake birth dates are real calendar dates of adults, spread over the year", () => {
  const values = draws("dob");
  for (const v of values) {
    const d = new Date(`${v}T00:00:00Z`);
    assert.equal(d.toISOString().slice(0, 10), v, v);
    const y = d.getUTCFullYear();
    assert.ok(y >= 1945 && y <= 2004, v);
  }
  assert.ok(new Set(values.map((v) => v.slice(5))).size > 100, "not all on one day");
});

test("fake Aadhaar numbers pass the check digit but start with 0, which is never issued", () => {
  for (const v of draws("aadhaar")) {
    const d = v.replace(/ /g, "");
    assert.match(v, /^0\d{3} \d{4} \d{4}$/);
    assert.ok(verhoeffValid(d), v);
    assert.equal(aadhaarValid(v), false, "the detector's own rule rejects it");
  }
});

test("fake UK postcodes have the postcode shape under the non-existent ZZ area, never ZZ99", () => {
  for (const v of draws("postal_uk")) {
    assert.match(v, /^ZZ\d{1,2} \d[A-Z]{2}$/);
    assert.ok(!v.startsWith("ZZ99"), v);
    assert.ok(detector.postal_uk.test(v) > 0, `${v} still reads as a postcode`);
  }
});

test("the level claims hold for the reserved and never-issued kinds", () => {
  for (const v of draws("email")) assert.match(v, /@example\.(com|org|net)$/);
  for (const v of draws("ssn")) assert.match(v, /^000-/);
  for (const v of draws("postal_us")) assert.ok(Number(v) < 501, v);
  for (const v of draws("url")) assert.match(v, /^https:\/\/example\.com\//);
  for (const v of draws("nhs")) assert.match(v, /^999/);
  for (const v of draws("ipv4")) assert.match(v, /^(192\.0\.2|198\.51\.100|203\.0\.113)\./);
});

test("confidence words", () => {
  assert.equal(confidenceWord(0.96), "High");
  assert.equal(confidenceWord(0.7), "Medium");
  assert.equal(confidenceWord(0.56), "Low");
});
