import type { Format, StyleId } from "@/presets/styles";
import type { Frame, Storyboard } from "@/film/types";
import type { AiId } from "./studioTypes";

/** Shapes shared by the dashboard, the browser client and the server. */

export interface Film {
  id: string;
  name: string;
  style: StyleId;
  format: Format;
  updatedAt: string;
  /** Kept at the top of the list. */
  pinned?: boolean;
  /** Put away: out of the list, not deleted. */
  archived?: boolean;
  /** The project it belongs to, if any. */
  project?: string;
}

/** Films that belong together, such as all films for one brand. What it holds is told to every new film in it. */
export interface Project {
  id: string;
  name: string;
  /** What every film in it should know: the product, who it is for, words to use or avoid. */
  notes: string;
  /** Pictures of the product that every new film in it starts with. */
  pictures: PictureRef[];
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ProjectChange = Partial<Pick<Project, "name" | "notes" | "pictures" | "archived">>;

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
  | { type: "you"; text: string; attachmentIds: string[]; style: StyleId; format: Format; /** The AI it was sent to. */ ai?: AiId }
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
  pinned?: boolean;
  archived?: boolean;
  /** null takes it out of its project. */
  project?: string | null;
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
