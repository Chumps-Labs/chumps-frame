/** Colours measured from the film. */
const COLOURS = [
  ["Slacking", "#edb531"],
  ["Working", "#5fc29b"],
  ["Rival", "#5f98e6"],
  ["Paper", "#f0eee5"],
  ["Headband", "#e3342b"],
  ["Character", "#0f0f0f"],
] as const;

const NOTES = [
  "One soft black character. It never speaks, its eyes do.",
  "Yellow means slacking. Green means work is getting done.",
  "Short heavy lines, one thought at a time.",
  "It melts when you scroll and stands up when you start.",
  "Sound: rubbery steps and small satisfied gulps.",
];

/** What the lab understood about the example product. */
export function ExampleBrand({ pictures }: { pictures: string[] }) {
  return (
    <div className="grid gap-6">
      <dl className="grid gap-4 sm:grid-cols-2">
        {[
          ["Name", "Not named yet"],
          ["What it is", "A productivity app with a character that grows with you"],
        ].map(([term, value]) => (
          <div key={term} className="rounded-lg border border-line px-4 py-3">
            <dt className="text-base text-ink-2">{term}</dt>
            <dd className="mt-0.5 leading-snug font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h3 className="text-[17px] font-medium tracking-normal">Colours</h3>
        <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {COLOURS.map(([name, hex]) => (
            <li key={hex}>
              <span className="block h-14 rounded-lg border border-line" style={{ background: hex }} />
              <span className="mt-1 block text-[15px] leading-snug text-ink-2">{name}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-[17px] font-medium tracking-normal">Pictures</h3>
        {pictures.length ? (
          <ul className="mt-2 grid grid-cols-3 gap-3">
            {pictures.map((src) => (
              <li key={src}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" className="aspect-video w-full rounded-lg border border-line object-cover" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-base text-ink-2">Nothing yet. They appear here once they are sent.</p>
        )}
      </div>
      <div>
        <h3 className="text-[17px] font-medium tracking-normal">Style notes</h3>
        <ul className="mt-2 grid gap-1.5 rounded-lg border border-line px-4 py-3">
          {NOTES.map((note) => (
            <li key={note} className="leading-snug">
              {note}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
