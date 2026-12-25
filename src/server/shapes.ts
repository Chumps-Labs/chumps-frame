import { z } from "zod";
import { PROPS, type PropId } from "@/film/types";
import { isStyleId, isHouseStyle } from "@/presets/styles";

/** Everything the browser sends is checked here before it reaches the database. */

const id = z.string().regex(/^[\w-]{4,64}$/);
const when = z.iso.datetime({ offset: true });
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const styleId = z.custom<"custom" | "draw">((value) => isStyleId(value), "Unknown style");
const houseStyle = z.custom<"draw">((value) => isHouseStyle(value), "Unknown style");
const format = z.enum(["16:9", "9:16", "both"]);

const shot = z.object({
  id,
  kind: z.enum(["title", "points", "screen", "end", "mascot", "split"]),
  text: z.string().max(400),
  note: z.string().max(200).optional(),
  points: z.array(z.string().max(120)).max(8).optional(),
  prop: z.enum(Object.keys(PROPS) as [PropId, ...PropId[]]).optional(),
  screen: id.optional(),
  beats: z.number().int().min(1).max(64),
  style: houseStyle.optional(),
});

export const boardShape = z.object({
  name: z.string().max(120),
  link: z.string().max(300).optional(),
  bpm: z.number().min(40).max(220),
  style: styleId,
  look: z
    .object({
      ground: hex,
      ink: hex,
      accent: hex,
      second: hex,
      voice: z.enum(["grotesk", "mono", "serif", "slab", "condensed", "round", "hand", "pixel"]),
      texture: z.enum(["none", "grain", "grid", "dots", "stars", "lines"]),
      movement: z.enum(["snappy", "soft", "stepped"]),
    })
    .optional(),
  accent: hex.optional(),
  notes: z.string().max(4000),
  shots: z.array(shot).max(40),
});

const messageBody = z.discriminatedUnion("type", [
  z.object({ type: z.literal("you"), text: z.string().max(6000), attachmentIds: z.array(id).max(20), style: styleId, format }),
  z.object({ type: z.literal("say"), text: z.string().max(4000) }),
  z.object({
    type: z.literal("progress"),
    steps: z.array(z.object({ label: z.string().max(120), state: z.enum(["waiting", "working", "done", "failed"]) })).max(12),
  }),
  z.object({ type: z.literal("storyboard"), versionId: id }),
  z.object({
    type: z.literal("film"),
    versionId: id,
    files: z.array(z.object({ frame: z.enum(["16:9", "9:16"]), extension: z.enum(["mp4", "webm"]), bytes: z.number() })).max(4),
  }),
  z.object({ type: z.literal("failed"), text: z.string().max(1000), retry: z.enum(["plan", "render"]) }),
]);

const picture = z.object({
  id,
  data: z.string().max(3_600_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
});

export const changeShape = z.object({
  name: z.string().min(1).max(160).optional(),
  style: styleId.optional(),
  format: format.optional(),
  messages: z.array(z.object({ id, at: when, body: messageBody })).max(60).optional(),
  versions: z
    .array(z.object({ id, number: z.number().int().min(1), at: when, why: z.string().max(400), rendered: z.boolean(), board: boardShape }))
    .max(20)
    .optional(),
  attachments: z
    .array(
      z.object({
        id,
        kind: z.enum(["link", "images", "video"]),
        use: z.enum(["product", "look"]),
        name: z.string().max(400),
        link: z.string().max(2000).optional(),
        note: z.string().max(2000),
        pictures: z.array(picture).max(12),
      }),
    )
    .max(20)
    .optional(),
});

export const createShape = z.object({ id, name: z.string().min(1).max(160), style: styleId, format });

export const linkShape = z.object({ link: z.string().min(3).max(2000) });
