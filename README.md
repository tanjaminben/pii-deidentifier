# PII Redactorium

Find likely personal information in files, choose how to treat it, and inspect a new copy with a record of the changes.

<p>
<a href="https://ben-tan.com/tools/pii-redactorium/"><img src="docs/images/buttons/pii-deidentifier.svg" height="50" alt="Try the tool"></a>&nbsp; 
<a href="LICENSE"><img src="docs/images/buttons/mit-license.svg" height="50" alt="MIT license"></a>&nbsp; 
<a href="https://ko-fi.com/itsbent"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/images/buttons/kofi-static.svg"><img src="docs/images/buttons/kofi.svg" height="50" alt="Throw money at me"></picture></a>&nbsp; 
</p>

*[Open at ben-tan.com](https://ben-tan.com/tools/pii-redactorium/).*

## What it does

1. Choose a CSV, Excel, Word, PDF, text, Markdown or log file, paste text or try a sample. For a workbook, select one sheet.
2. Review each match alongside its proposed output. Use Keep, Redact, Hash, Mask or Fake data. Open Why to check the evidence and the source of a replacement. Add a name the rules missed for this file only.
3. Inspect the output, including the fields that stayed unchanged. Download the recipient file separately from your internal JSON record. A batch has separate ZIPs for recipient files and records. Files with no value changes stay out unless you deliberately include them.

The [hosted tool](https://ben-tan.com/tools/pii-redactorium/) keeps pasted text and one-off phrases in this tab. Only the standalone interface offers a reusable key, a fake-data seed and saved treatment presets. Both interfaces can save custom detection patterns in this browser. See the [site privacy notice](https://ben-tan.com/privacy).

Parsing and transformations happen in the browser; file contents are not uploaded. Pattern detection can miss personal information. Always inspect the result before sharing it.

## Run locally

Use Node.js 22.13 or newer on the 22.x line, or Node.js 24 or newer. Run these commands from the repository root:

```sh
npm ci --prefix frontend
npm start --prefix frontend -- --host 127.0.0.1
```

Open the loopback URL printed by Vite. This starts the standalone engine interface; the hosted tool has a separate website presentation.

## Build and check

```sh
npm test --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
```

The static output is `frontend/build/`, including `THIRD-PARTY-LICENSES.txt`. The source directory retains `redactorium` identifiers for compatibility.

## Limitations

- **Detection:** known patterns, checksums, labels, and column shapes are clues, not a complete identification of people. Some labeled names and short opening lines are recognized. Names in prose, organizations and text in images can be missed.
- **Word:** supported text parts are processed; comments, tracked-change metadata, author/company fields, and other listed metadata are removed. Pictures, embedded files, charts, SmartArt, imported HTML or RTF chunks and list-numbering text are not read and remain in the file; the page lists them.
- **PDF:** output is a new text-only PDF, or a UTF-8 text file when the PDF font cannot preserve the treated characters. Original layout, images, attachments, and metadata are not preserved. A scan without a text layer cannot be processed. Hidden source text may become visible in the new document.
- **Spreadsheets:** the output contains the selected sheet. Check the list of omitted sheets and the retained sheet name.
- **Hashing:** equal values receive equal codes within a run or batch. A key supplied in the standalone app can preserve codes across runs. Transformed data can still identify someone.

See [processing details](docs/PROCESSING.md) for detector rules, document handling, replacement ranges, and the change record. No treatment guarantees anonymity.

## License and credits

Engine code uses the [MIT license](LICENSE). Retain bundled dependency notices and font licenses. Artwork has its own applicable rights.

---

Made by [Ben Tan](https://ben-tan.com). [Report a security issue](SECURITY.md).
