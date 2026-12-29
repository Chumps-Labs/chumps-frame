import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { basename, extname, isAbsolute, join, relative } from "node:path";
import { Readable } from "node:stream";
import { folderOf } from "@/server/studio/engine";
import { localOnly } from "@/server/studio/local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp4": "video/mp4" };
/** Only the pictures and videos the engine made, never a project's other files. */
const FOLDERS = new Set(["stills", "renders"]);

type Context = { params: Promise<{ project: string; path: string[] }> };

export async function GET(request: Request, { params }: Context) {
  const refused = localOnly(request);
  if (refused) return refused;
  const { project, path } = await params;
  const type = TYPES[extname(path.at(-1) ?? "").toLowerCase()];
  if (!type || !FOLDERS.has(path[0])) return new Response("Not found", { status: 404 });
  let file: string;
  let size: number;
  try {
    const folder = await realpath(await folderOf(project));
    file = await realpath(join(folder, ...path));
    const inside = relative(folder, file);
    if (inside.startsWith("..") || isAbsolute(inside)) throw new Error("outside");
    size = (await stat(file)).size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download");
  const headers: Record<string, string> = {
    "content-type": type,
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=3600",
    "x-content-type-options": "nosniff",
    ...(type === "image/svg+xml" && { "content-security-policy": "sandbox" }),
    ...(download !== null && { "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(download || basename(file))}` }),
  };

  // A video player asks for pieces, so it can jump about.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    headers["content-range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["content-length"] = String(end - start + 1);
  const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(stream, { status: headers["content-range"] ? 206 : 200, headers });
}
