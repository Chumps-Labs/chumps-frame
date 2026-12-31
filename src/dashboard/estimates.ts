import { lookFor } from "@/api/looks";
import { about, AI_SHORT, estimatePlan, estimateRender } from "@/api/progress";
import { lengthAsked } from "@/api/length";
import { parseScript } from "@/api/script";
import { tellsStory } from "@/api/story";
import type { EngineAi, StudioStatus } from "@/api/studioTypes";
import type { StyleId } from "@/presets/styles";
import type { DraftAttachment } from "./store";

/** What the next send is likely to take, said plainly. */
export function sendEstimate(
  ai: EngineAi,
  studio: StudioStatus,
  style: StyleId,
  attachments: DraftAttachment[],
  change: { drawn: boolean; shots: number } | null,
  text: string,
): string {
  const product = attachments.filter((a) => a.use === "product");
  const tale = !change && !product.length && Boolean(parseScript(text) || style === "town" || tellsStory(text, false));
  const pictures = Math.min(4, product.reduce((n, a) => n + (a.kind === "video" ? Math.min(3, a.pictures.length) : a.pictures.length), 0));
  const look = lookFor(style);
  // With an AI plan or key every shot is drawn in code; Qwen's films have their own steps, whatever the style.
  const drawn = change ? change.drawn : Boolean(look?.drawn) && ai !== "qwen";
  const seconds = estimatePlan(
    {
      ai,
      change: Boolean(change),
      link: product.some((a) => a.kind === "link"),
      pictures,
      drawn,
      lookChosen: Boolean(look && !look.drawn),
      shots: change?.shots,
      tale,
      seconds: lengthAsked(text) ?? (tale ? 60 : 30),
    },
    studio.timings,
  );
  const what = change ? (drawn ? "redrawing a shot" : "a change") : tale ? "a story" : "a storyboard";
  return `With ${AI_SHORT[ai]}, ${what} takes ${about(seconds)}.`;
}

/** How long rendering takes, both ways. */
export function renderEstimate(studio: StudioStatus | null, filmSeconds: number, formats: number): string {
  if (!studio) return "";
  const final = estimateRender(filmSeconds, formats, false, studio.timings);
  const draft = estimateRender(filmSeconds, formats, true, studio.timings);
  const [slow, fast] = [about(final), about(draft)];
  return slow === fast ? `Rendering takes ${slow}.` : `Rendering takes ${slow}; a quick draft ${fast}.`;
}
