import { writeFile } from "node:fs/promises";
import { join } from "node:path";

/** What an AI is sent, in the shape every OpenAI-style service takes, and the ways it is laid out for the ones that take another. */

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface Msg {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

export const textOf = (content: Msg["content"]) =>
  typeof content === "string" ? content : content.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");

export const systemOf = (messages: Msg[]) => messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");

/** Command-line tools take one prompt, so a conversation is laid out as one. */
export function flatten(messages: Msg[]) {
  const images = messages.flatMap((m) => (Array.isArray(m.content) ? m.content.flatMap((p) => (p.type === "image_url" ? [p.image_url.url] : [])) : []));
  const prompt = messages
    .filter((m) => m.role !== "system")
    .map((m) => (m.role === "assistant" ? `<your_previous_answer>\n${textOf(m.content)}\n</your_previous_answer>` : textOf(m.content)))
    .join("\n\n");
  return { system: systemOf(messages), prompt, images };
}

/** The kind and the bytes of a picture given as a data address. */
export const dataUrl = (url: string) => {
  const m = url.match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  return m ? { type: m[1], data: m[2] } : null;
};

/** Puts the pictures of a conversation in a folder, for a tool that reads files. */
export async function picturesIn(dir: string, images: string[]): Promise<string[]> {
  const files: string[] = [];
  for (const [i, url] of images.entries()) {
    const picture = dataUrl(url);
    if (!picture) continue;
    const file = `image-${i + 1}.${picture.type === "image/png" ? "png" : "jpg"}`;
    await writeFile(join(dir, file), Buffer.from(picture.data, "base64"));
    files.push(file);
  }
  return files;
}
