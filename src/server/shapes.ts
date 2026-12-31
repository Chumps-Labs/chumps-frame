import { z } from "zod";
import { PROPS, type PropId } from "@/film/types";
import { AI_IDS, EFFORTS, KEY_AIS, type EngineAi } from "@/api/studioTypes";
import { isStyleId, isHouseStyle } from "@/presets/styles";

const ENGINE_AIS = AI_IDS.filter((id): id is EngineAi => id !== "demo") as [EngineAi, ...EngineAi[]];

/** Everything the browser sends is checked here before it reaches the database or the engine. */

const id = z.string().regex(/^[\w-]{4,64}$/);
const when = z.iso.datetime({ offset: true });
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const styleId = z.custom<"custom" | "draw">((value) => isStyleId(value), "Unknown style");
const houseStyle = z.custom<"draw">((value) => isHouseStyle(value), "Unknown style");
const format = z.enum(["16:9", "9:16", "both"]);

/** A brief can be long: the box takes it, so the record must too. */
const BRIEF = 20_000;

/** Shot and project names from the engine can be short, like "end". */
const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/);

const shot = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/),
  kind: z.enum(["title", "points", "screen", "end", "mascot", "split"]),
  text: z.string().max(400),
  note: z.string().max(200).optional(),
  points: z.array(z.string().max(120)).max(8).optional(),
  prop: z.enum(Object.keys(PROPS) as [PropId, ...PropId[]]).optional(),
  screen: id.optional(),
  beats: z.number().int().min(1).max(96),
  style: houseStyle.optional(),
  label: z.string().max(80).optional(),
  limit: z.tuple([z.number(), z.number()]).optional(),
  locked: z.boolean().optional(),
});

const engineData = z.object({
  project: slug,
  video: z.looseObject({ shots: z.array(z.looseObject({ id: z.string().max(64), type: z.string().max(20), beats: z.number() })).max(240) }),
  brand: z.looseObject({
    name: z.string().max(40),
    logo: z.string().max(200),
    colours: z.looseObject({ primary: hex, accent: hex, ink: hex, paper: hex }),
  }),
  stills: z.record(z.string().max(64), z.string().max(400)),
  at: z.string().max(40).optional(),
});

const boardShape = z.object({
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
  // a ten-minute film is well under this
  shots: z.array(shot).max(240),
  engine: engineData.optional(),
});

const messageBody = z.discriminatedUnion("type", [
  z.object({ type: z.literal("you"), text: z.string().max(BRIEF), attachmentIds: z.array(id).max(20), style: styleId, format, ai: z.enum(AI_IDS).optional() }),
  z.object({ type: z.literal("say"), text: z.string().max(8000) }),
  z.object({
    type: z.literal("progress"),
    steps: z.array(z.object({ label: z.string().max(120), state: z.enum(["waiting", "working", "done", "failed"]) })).max(60),
  }),
  z.object({ type: z.literal("storyboard"), versionId: id }),
  z.object({
    type: z.literal("film"),
    versionId: id,
    files: z
      .array(z.object({ frame: z.enum(["16:9", "9:16"]), extension: z.enum(["mp4", "webm"]), bytes: z.number(), url: z.string().max(400).optional() }))
      .max(4),
  }),
  z.object({ type: z.literal("failed"), text: z.string().max(1000), retry: z.enum(["plan", "render"]) }),
]);

const picture = z.object({
  id,
  data: z.string().max(3_600_000).regex(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/),
});

const attachment = z.object({
  id,
  kind: z.enum(["link", "images", "video"]),
  use: z.enum(["product", "look"]),
  name: z.string().max(400),
  link: z.string().max(2000).optional(),
  note: z.string().max(2000),
  pictures: z.array(picture).max(12),
});

const modelChoice = z.object({ model: z.string().max(200), effort: z.union([z.enum(EFFORTS), z.literal("")]) });

export const runShape = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("plan"),
    filmId: id,
    ai: z.enum(ENGINE_AIS),
    choice: modelChoice.optional(),
    text: z.string().max(BRIEF),
    style: styleId,
    format,
    attachments: z.array(attachment).max(20),
    palette: z.array(hex).max(8).optional(),
    about: z.string().max(6200).optional(),
    previous: engineData.optional(),
    restyle: z.boolean().optional(),
  }),
  z.object({ kind: z.literal("render"), filmId: id, format, draft: z.boolean(), engine: engineData }),
]);

export const editShape = z.object({ engine: engineData, board: boardShape });

export const settingsShape = z.object({
  choice: modelChoice.extend({ ai: z.enum(ENGINE_AIS) }).optional(),
  key: z
    .object({
      ai: z.enum(KEY_AIS),
      key: z.string().max(400).optional(),
      url: z.url({ protocol: /^https?$/ }).max(300).optional(),
      remove: z.boolean().optional(),
    })
    .optional(),
});

export const logoShape = z.object({
  engine: engineData,
  data: z.string().max(3_000_000).regex(/^data:image\/(?:png|svg\+xml);base64,[A-Za-z0-9+/=]+$/),
});

const pictures = z.array(picture).max(12);

export const projectShape = z.object({ id, name: z.string().trim().min(1).max(80), notes: z.string().max(6000).default(""), pictures: pictures.default([]) });
export const projectChangeShape = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  notes: z.string().max(6000).optional(),
  pictures: pictures.optional(),
  archived: z.boolean().optional(),
});
export const copyShape = z.object({ id });

export const changeShape = z.object({
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  project: id.nullable().optional(),
  name: z.string().min(1).max(160).optional(),
  style: styleId.optional(),
  format: format.optional(),
  messages: z.array(z.object({ id, at: when, body: messageBody })).max(60).optional(),
  versions: z
    .array(z.object({ id, number: z.number().int().min(1), at: when, why: z.string().max(400), rendered: z.boolean(), board: boardShape }))
    .max(20)
    .optional(),
  attachments: z.array(attachment).max(20).optional(),
  remove: z
    .object({ messages: z.array(id).max(2000).optional(), versions: z.array(id).max(2000).optional(), attachments: z.array(id).max(2000).optional() })
    .optional(),
});

export const createShape = z.object({ id, name: z.string().min(1).max(160), style: styleId, format, project: id.optional() });

export const linkShape = z.object({ link: z.string().min(3).max(2000) });
