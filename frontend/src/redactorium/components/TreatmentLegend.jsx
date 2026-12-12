const options = [
  ["Redact", "RedactValues", "[REDACTED]", "Remove the entire matched value. The words around it stay."],
  ["Hash", "CodedValues", "5f1c0a9e83b2d746", "Use a keyed code. Repeated values stay linkable within this run."],
  ["Mask", "LessExactValues", "+1 415 *** ****", "Keep part of a value, such as the area code. Masking alone does not establish HIPAA de-identification."],
  ["Fake data", "FakeValues", "(212) 555-0187", "Use a fictional replacement of the same kind. Short lists can repeat."],
];

export default function TreatmentLegend({ Help, examples = false }) {
  const links = options.map(([label, section, example, detail]) => (
    <div className={examples ? "example" : "hint"} key={section}>
      {Help ? <Help section={section} exclusive>{label}</Help> :
        <details><summary className="why">{label}</summary><p className="small">{detail}</p></details>}
      {examples && <span className={'code' + (section === "RedactValues" ? " redacted" : "")}>{example}</span>}
    </div>
  ));
  if (!examples) return <div className="links" data-testid="treatment-legend"><span className="eyebrow">Treatments</span>{links}</div>;
  return <section className="specimen" data-testid="treatment-legend">
    <h2>One number, four choices</h2>
    <p className="reference">Start with <span className="code marker">+1 415 555 0134</span></p>
    {links}
    <p className="why-note">Mask keeps the area code. Choose Redact to remove the whole number.</p>
  </section>;
}
