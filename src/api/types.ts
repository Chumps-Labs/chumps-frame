import type { Format, StyleId } from "@/presets/styles";
import type { Frame, Storyboard } from "@/film/types";

/** Shapes shared by the dashboard, the browser client and the server. */

export interface Film {
  id: string;
  name: string;
  style: StyleId;
  format: Format;
  updatedAt: string;
}

/** "product" shows up in the film. "look" only steers how it looks. */
export type Use = "product" | "look";

export interface PictureRef {
  id: string;
  /** A data URL, already scaled down in the browser. */
  data: string;
}

export interface Attachment {
  id: string;
  kind: "link" | "images" | "video";
  use: Use;
  name: string;
  link?: string;
  /** What the person likes about a reference. */
  note: string;
  pictures: PictureRef[];
}

export interface Step {
  label: string;
  state: "waiting" | "working" | "done" | "failed";
}

export interface FileInfo {
  frame: Frame;
  extension: "mp4" | "webm";
  bytes: number;
  /** Where the engine's file is served from. Browser-made files live in this browser instead. */
  url?: string;
}

export type MessageBody =
  | { type: "you"; text: string; attachmentIds: string[]; style: StyleId; format: Format }
  | { type: "say"; text: string }
  | { type: "progress"; steps: Step[] }
  | { type: "storyboard"; versionId: string }
  | { type: "film"; versionId: string; files: FileInfo[] }
  | { type: "failed"; text: string; retry: "plan" | "render" };

export interface Message {
  id: string;
  at: string;
  body: MessageBody;
}

export interface Version {
  id: string;
  number: number;
  at: string;
  why: string;
  rendered: boolean;
  board: Storyboard;
}

export interface FilmRecord {
  film: Film;
  messages: Message[];
  versions: Version[];
  attachments: Attachment[];
}

export interface FilmChange {
  name?: string;
  style?: StyleId;
  format?: Format;
  messages?: Message[];
  versions?: Version[];
  attachments?: Attachment[];
  /** Ids to take out, before anything above is added. */
  remove?: { messages?: string[]; versions?: string[]; attachments?: string[] };
}

/** What the server read from a product page. */
export interface SiteFacts {
  link: string;
  host: string;
  name: string;
  title: string;
  description: string;
  headings: string[];
  colour?: string;
  /** The page's own share image, as a data URL. */
  picture?: string;
}

/** An error whose message can be shown to the person as it is. */
export class PlainError extends Error {}

export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}
