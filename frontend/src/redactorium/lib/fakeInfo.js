// What the reader needs to trust a finding and a fake (Ben, 2026-12-08: assurance notes like
// the Test Data Generator's; the level names and their order are this tool's own). Three things per kind of data:
//   misses — what its detection rule can miss or catch by mistake;
//   level  — how sure we are that its fake belongs to no one (FAKE_LEVELS, strongest first);
//   fake   — where the fake comes from, in one plain sentence.
// tests/fakeInfo.test.mjs holds every built-in detector to an entry here, and every "fake"
// sentence to what synthetic() really makes.

export const FAKE_LEVELS = {
  reserved: { rank: 1, label: "Reserved", what: "A standard or the issuing authority sets these values aside, so they belong to no one." },
  test: { rank: 2, label: "Test value", what: "A published test number for test systems only. It belongs to no one." },
  invalid: { rank: 3, label: "Never issued", what: "Shaped right, but breaks an issuing rule, so no real one can match." },
  marked: { rank: 4, label: "Obviously fake", what: "Built from words like Sample or Placeholder, so a reader can see it is made up." },
  made_up: { rank: 5, label: "Made up", what: "A random value. Not tied to anyone, but nothing rules out a real match." },
  example: { rank: 6, label: "Example", what: "A well-known documentation example. Not a reserved range, and the bank codes in it are real." },
  unverified: { rank: 7, label: "Shape only", what: "Shaped like the real thing. No reserved range exists, so a real match is unlikely but possible." },
};

export const KIND_INFO = {
  email: { level: "reserved", fake: "A sample label and number at example.com, .org or .net, domains RFC 2606 reserves.", misses: "Addresses written with “at” and “dot”." },
  phone: { level: "reserved", fake: "A 555-0100 to 555-0199 number, which NANPA keeps for fiction, in a US area code.", misses: "Numbers without a country or area code, and extensions." },
  ssn: { level: "invalid", fake: "Starts with 000, an area the SSA never issues.", misses: "Nine digits with no dashes and no SSN or ITIN label nearby." },
  credit_card: { level: "test", fake: "A card processor's published test number.", misses: "Card numbers split across cells or masked already." },
  iban: { level: "example", fake: "An example from the SWIFT IBAN registry.", misses: "Account numbers without the country prefix." },
  ipv4: { level: "reserved", fake: "An address in a block RFC 5737 keeps for documentation.", misses: "Addresses written in other notations, such as hex." },
  ipv6: { level: "reserved", fake: "An address under 2001:db8::, which RFC 3849 keeps for documentation.", misses: "Addresses with an IPv4 part on the end." },
  uk_nino: { level: "invalid", fake: "Starts with QQ. HMRC never issues numbers starting with Q.", misses: "Numbers run together with no National Insurance label nearby." },
  geo_coord: { level: "made_up", fake: "0.0000, a point at sea where nobody lives. Every value gets the same one.", misses: "Coordinates in a column not named for them, and coordinates inside text." },
  username: { level: "marked", fake: "A login such as test-user-4k2p9x.", misses: "Usernames outside a column named for logins or handles. Check this one." },
  dob: { level: "made_up", fake: "A random date for an adult born 1945 to 2004.", misses: "Dates with no birth label nearby, and ages." },
  passport: { level: "unverified", fake: "A letter and zero-led digits. No issuer reserves test numbers.", misses: "Numbers with no passport label nearby." },
  us_dl: { level: "unverified", fake: "A Z and zero-led digits. States reserve no test numbers.", misses: "State formats that are not letters then digits, and numbers with no license label." },
  postal_us: { level: "invalid", fake: "A ZIP below 00501, the lowest in use.", misses: "ZIP codes with no state or ZIP label nearby, and ZIPs under a column name that is not ZIP or postal." },
  postal_uk: { level: "invalid", fake: "A ZZ postcode. ZZ is not a UK postcode area.", misses: "Partial postcodes, such as the district alone." },
  address_street: { level: "marked", fake: "A made-up street such as 200 Sample Street.", misses: "Addresses without a street word, PO boxes, apartments." },
  person_name: { level: "marked", fake: "A first name and a surname such as Specimen or Placeholder.", misses: "Single names, nicknames, names in lowercase. Check this one." },
  place_us: { level: "marked", fake: "A made-up town in the non-state ZZ, such as Exampleville.", misses: "Cities without a state, places outside the US, and states on their own." },
  company: { level: "marked", fake: "A made-up company such as Placeholder Industries Inc.", misses: "Company names without Inc., LLC or a similar ending." },
  job_title: { level: "marked", fake: "A made-up title such as Sample Coordinator.", misses: "Titles outside a title column." },
  nhs: { level: "reserved", fake: "A number in the 999 range the NHS keeps for testing.", misses: "Numbers that fail the check digit, which are left alone." },
  aadhaar: { level: "invalid", fake: "Starts with 0, which Aadhaar numbers for people never do.", misses: "Numbers with no Aadhaar label nearby." },
  url: { level: "reserved", fake: "A page on example.com, which RFC 2606 reserves.", misses: "Web addresses without http:// or https://." },
  mac: { level: "reserved", fake: "An address in 00-00-5E-00-53, the block RFC 7042 keeps for documentation.", misses: "Addresses written without separators." },
};

// How sure the rule is about this column, in words. The number stays for the record.
export function confidenceWord(c) {
  if (c >= 0.85) return "High";
  if (c >= 0.6) return "Medium";
  return "Low";
}
export const CONFIDENCE_HELP = "How sure the rule is. Low means look at the values yourself.";

export const infoFor = (detectorId) => KIND_INFO[detectorId] || null;
export const levelFor = (detectorId) => {
  const info = infoFor(detectorId);
  return info ? { id: info.level, ...FAKE_LEVELS[info.level] } : null;
};
