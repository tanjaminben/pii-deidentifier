# Processing details

## What it reads

CSV, Excel (XLSX and XLS), Word (DOCX), PDF, text, Markdown, and log files. You can also paste plain text.
Batch exports separate recipient files from internal records. The records ZIP contains a manifest.
A file without value changes stays out of the recipient ZIP unless you include it explicitly.

## How it finds things

Two ways, and the findings table says which one produced each row.

- **A spreadsheet column whose cells are personal data** (every cell an email address, a phone
  number, a name) is one row in the table. Its treatment rewrites every cell in the column.
- **Personal data inside text**: a sentence in a PDF, a paragraph in a Word file, a line in a log, a
  notes column in a spreadsheet. Each kind found there (email addresses, phone numbers, card and ID
  numbers) is its own row, with a count. Its treatment rewrites only the matched characters and
  leaves the rest of the sentence alone.

Inside text, card numbers, IBANs and NHS numbers must pass their checksums, and never-issued SSNs
are rejected. Area 9XX counts: the IRS issues ITINs there, so they are found as SSNs. Kinds that only mean something next to a label (a date is a date of birth after "born" or
"DOB") need the label. Names are candidates after a label such as "Name:" or "Dear", or on
a short line of two to four capitalized words among a document's first five non-empty body lines.
The opening-line rule rejects common headings, roles and region words and carries a lower score;
it can still mistake a title for a name. Every exact, case-sensitive whole-name repeat of a found
name is then checked across that document, including Word headers and footers. Other names in
prose are not found. The rule does not learn names from another file or a spreadsheet.

**Place** finds shapes such as "Redlands, CA" or "Los Angeles, California", on their own or inside
a sentence. It checks the state against the 50 US states and DC, not the city against a directory.
The suggested treatment removes the whole place; Mask keeps only the state. Fake data uses named placeholders ending in `ZZ`, which is not a US state abbreviation. Free-form
regions such as "Greater Los Angeles Area" are outside this rule.

These patterns do not identify employers, schools or other organizations in running text.
PII Redactorium does not make a resume anonymous by itself; read the output before it goes out.

In a spreadsheet, some weak shapes count only in a column named for them: five digits in a ZIP
column, six to nine letters and digits in a passport or driver's license column, a decimal in a
latitude or longitude column, a single word in a username or handle column, and a date with a
two-digit year in a birth-date column. Customer, order and ticket IDs have the same shapes, and
would otherwise be read as passports. Column names are read as words, so `StudentName`,
`dateOfBirth` and `first_name` all count. Roster words count as names: student, learner,
instructor, trainer, trainee, participant and similar.

Keep is the starting point for guesses supported only by a heading. Gender, ethnicity,
diagnosis and salary headings flag fields to check. A positive match inside text still has its
own treatment. The "Also find in this file" box matches literal phrases without regard to case.
These temporary entries stay in memory. Saved custom rules are a separate feature.

**The header row** is scanned too. A column name that holds personal data (a sign-up sheet with
one column per person, an email in a column name) gets its own row, which renames the column to
a numbered heading. Name-only guesses default to Keep. Show originals reveals the comparison.

The detectors live in [`frontend/src/redactorium/lib/`](../frontend/src/redactorium/lib/):

| File | What it holds |
|---|---|
| `piiPatterns.js` | The whole-cell detectors: name, pattern, checksum, and the plain rule shown in the table |
| `textScan.js` | The in-text patterns: where each kind sits inside a sentence, as exact character ranges |
| `places.js` | US city/state shapes, state extraction and fictional place placeholders |
| `detector.js` | Turns a parsed file into findings rows, whole-cell or in-text |
| `customRules.js` | Your own patterns, for the identifiers only your organization uses |
| `transformers.js` | The treatments: keep, redact, Hash, Mask, Fake data |
| `parsers.js` | Turning each supported format into rows and text |
| `pdfText.js` | Separating PDF text items by line and column geometry |
| `docxHandler.js` | Word files: every text part, the cleaning, and a write-back that keeps formatting |
| `exporters.js` | The output and the record |

Nothing is changed until you apply the treatments, and every treatment can be changed first.

## Word, PDF and spreadsheet specifics

- **Word:** headers, footers, footnotes, endnotes, image alt text, hyperlink addresses and the
  document title are treated like the body. Comments, tracked changes (accepted as final), the
  author, company, identifier, category, status, template and hyperlink-base fields, content-control
  data, tags and titles, and document variables are removed from the output, and the record
  lists them. A header saved under an unusual part name is read too. Non-breaking hyphens read as
  hyphens, so a phone number typed with them is found. Pictures, embedded files, charts, SmartArt,
  imported HTML or RTF chunks and list-numbering text are not read and stay as they are; the page
  says so. Hidden text is treated like the rest, and the page warns that you can't see it in Word.
- **PDF:** the output is a new text-only PDF when its font supports the treated characters.
  Otherwise, it is a UTF-8 text file that preserves those characters. PDF output keeps the
  original page breaks. Layout, images,
  attachments and metadata stay behind. Text the original hid (white text, words under a black box,
  an invisible scan layer) is extracted with the rest and becomes ordinary visible text; the page
  says so. A scanned PDF with no text layer has nothing to read, and the page says that instead of
  returning an empty file.
  Text items on separate baselines or across large column gaps are read as separate lines even
  when the PDF omits a line-break marker, so a header name is not joined to a neighboring field.
- **Spreadsheets.** Choose one sheet. The first visible populated sheet is selected initially.
  The output contains just that sheet. The tool names omitted sheets and checks for a headerless first row.

## Hash

Hash uses the first 16 hexadecimal characters of HMAC-SHA-256. Each run or batch gets a fresh
key by default. Matching codes can still link people. The hosted tool has no key, seed or preset
controls. The standalone app offers these under Advanced. Saved custom rules use this browser's
local storage. See the [site privacy notice](https://ben-tan.com/privacy).

## Mask and Fake data

Mask keeps the rough part and drops the rest: a date of birth keeps its year, a ZIP code
its first three digits, an IP address its network, a phone number its country and area code.

Fake data makes a stand-in for each value. This does not guarantee that the complete output
is anonymous. The same real value gets the same fake everywhere in the file (or the batch), and two
different values never share one while the range has room. Test card numbers and example IBANs come
from short published lists, so they repeat.

Not every fake is equally fake. The review step tags each one, strongest first:

| Tag | Kinds | Why it belongs to no one |
| --- | --- | --- |
| Reserved | email, phone, IP addresses, web address, MAC, NHS number | A standard or the issuing authority sets the range aside: RFC 2606 example domains, NANPA's 555-0100 to 555-0199, RFC 5737 and RFC 3849 documentation addresses, the RFC 7042 documentation MAC block (00-00-5E-00-53), the NHS 999 test range. |
| Test value | card number | Payment processors publish these test numbers. |
| Never issued | SSN, US ZIP, UK postcode, UK National Insurance, Aadhaar | Shaped right but breaks an issuing rule: SSN area 000, a ZIP below 00501, the ZZ postcode area (ZZ99 is left to the NHS), a National Insurance number starting with Q, an Aadhaar number starting with 0. |
| Obviously fake | name, street, place, company, job title, username | Built from words like Placeholder, Specimen or Exampleville, or a test-user- login. |
| Made up | date of birth, map coordinates | A random adult birth date, not reserved. It identifies no one on its own. Coordinates all become 0.0000, a point at sea. |
| Example | IBAN | The SWIFT IBAN registry's examples. Well known, but their bank codes are real. |
| Shape only | passport, US driver's license | No issuer reserves test numbers. The zero-led shape makes a real match unlikely, not impossible. |

Some kinds have few safe values: about 500 fake ZIPs, 760 documentation IPv4 addresses, 256
documentation MACs, a handful of test cards and example IBANs. In a long file their fakes repeat,
and the record says which kinds ran out. Do not join or count on those columns.

Mask keeps an IPv4 /16 and an IPv6 /32 (a provider's block, not a household), rounds
coordinates to one decimal place (about 11 km), and masks each phone number in a cell that holds
more than one.

The code key (standalone app only) makes codes repeatable across runs. Anyone holding it can
rebuild the code of a short value, such as an SSN, by trying every possible one, so use a long
random key ("Make a strong key") and keep it private. With no key, the key is random and never
stored.

Fake phone numbers use an area code in service and the format (212) 555-0146, with no leading +, so
a spreadsheet never reads them as formulas.

## The record

The internal JSON record lists detector types, decisions, counts, format limits, input and output
SHA-256 hashes when generated, and timestamps. The file for the recipient gets a neutral name.
The record omits matched examples and the hash key. It can identify people through source names,
custom rule names, retained headers or sheet names. Keep it separate.
