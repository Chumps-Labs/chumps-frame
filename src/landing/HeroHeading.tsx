import type { Look } from "@/mascot/looks";

const LINES = ["Launch films", "in any style", "you can name"];

/** The heading, made of the same stuff as the mascot. Every look keeps the same line height, so nothing moves. */
/** Cut paper: every letter is its own piece, so each gets its own colour. */
const cutOut = (line: string) =>
  [...line].map((letter, i) => (
    <span key={i} className="hero-letter">
      {letter}
    </span>
  ));

function Words({ style }: { style: Look }) {
  return LINES.map((line, i) => (
    <span key={line} className="hero-line">
      {style === "fur" && (
        // One px on the baseline, taken back by a margin, so its words land exactly on the real ones.
        <svg aria-hidden width="1" height="1" className="hero-stitch">
          <text y="1">{i === 2 ? `${line}.` : line}</text>
        </svg>
      )}
      <span className="hero-words">
        {style === "build" ? cutOut(line) : line}
        {i === 2 && <span className="hero-dot">.</span>}
      </span>
    </span>
  ));
}

export function HeroHeading({ style, before }: { style: Look; before: Look | null }) {
  return (
    <div className="relative">
      <svg aria-hidden width="0" height="0" className="absolute">
        <filter id="felt" x="-5%" y="-15%" width="110%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="4.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <h1 data-layer="now" className="headline" data-look={style}>
        <Words style={style} />
      </h1>
      {before && (
        <div data-layer="before" aria-hidden className="headline absolute inset-0" data-look={before}>
          <Words style={before} />
        </div>
      )}
    </div>
  );
}
