// The standalone page's footer (docs/design/DESIGN-SYSTEM.md §7). Hidden in embed mode,
// where the host page's own footer follows the tool.
export default function Footer() {
  return (
    <footer className="site-colophon">
      <nav aria-label="Footer">
        <a href="https://ben-tan.com/tools/pii-deidentifier/">PII De-identifier</a>
        <a href="https://github.com/tanjaminben/pii-deidentifier">Source</a>
        <a href="mailto:hello@ben-tan.com">Contact</a>
      </nav>
    </footer>
  );
}
