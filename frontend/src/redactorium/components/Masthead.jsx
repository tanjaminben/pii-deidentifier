import { TID } from "@/redactorium/constants/testIds";

export default function Masthead() {
  return (
    <header data-testid={TID.siteHeader}>
      <div className="max-w-6xl mx-auto px-4 md:px-6 pt-8 md:pt-10 pb-2">
        <h1
          data-testid={TID.mastheadTitle}
          tabIndex="-1"
          className="uppercase leading-none break-words"
          style={{
            fontFamily: "'Anton', Impact, sans-serif",
            fontSize: "clamp(3rem, 7vw, 5.5rem)",
            letterSpacing: "-0.02em",
          }}
        >
          PII Redactorium
        </h1>
      </div>
    </header>
  );
}
