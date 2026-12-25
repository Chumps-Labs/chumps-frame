import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import zlib from "node:zlib";
import { PlainError, type SiteFacts } from "@/api/types";

/**
 * Reads a public product page. The address is checked after DNS, the request
 * is pinned to the checked address, and every redirect is checked again, so a
 * link can never reach this machine or its network.
 */

const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const) {
  PRIVATE.addSubnet(net, bits, "ipv4");
}
for (const [net, bits] of [
  ["::", 128],
  ["::1", 128],
  ["64:ff9b::", 96],
  ["100::", 64],
  ["2001::", 32],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const) {
  PRIVATE.addSubnet(net, bits, "ipv6");
}

export function isPrivateAddress(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  if (mapped) return isPrivateAddress(mapped);
  const family = isIP(address);
  if (!family) return true;
  if (/^::ffff:/i.test(address)) return true;
  return PRIVATE.check(address, family === 6 ? "ipv6" : "ipv4");
}

export function parseLink(raw: string): URL {
  const text = raw.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `${"https:"}//${text}`);
  } catch {
    throw new PlainError("That does not look like a web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new PlainError("Only web links work here.");
  if (url.username || url.password) throw new PlainError("Links with a password in them are not accepted.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new PlainError("Links with a port number are not accepted.");
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  const local = host === "localhost" || /\.(?:localhost|local|internal|lan|home|test|invalid|example)$/.test(host);
  if (local || (!isIP(host) && !host.includes("."))) throw new PlainError("That address is not on the public web.");
  if (isIP(host) && isPrivateAddress(host)) throw new PlainError("That address is not on the public web.");
  return url;
}

interface Answer {
  url: URL;
  type: string;
  body: Buffer;
}

async function get(target: URL, accept: string, limit: number, deadline: AbortSignal, hops = 0): Promise<Answer> {
  const host = target.hostname.replace(/^\[|\]$/g, "");
  let found: { address: string; family: number }[];
  try {
    found = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new PlainError("I could not find that site. Check the address.");
  }
  if (!found.length || found.some((entry) => isPrivateAddress(entry.address))) {
    throw new PlainError("That address is not on the public web.");
  }
  const checked = found.find((entry) => entry.family === 4) ?? found[0];
  const pinned: LookupFunction = (_host, options, done) => {
    if (options.all) done(null, [checked]);
    else done(null, checked.address, checked.family);
  };

  const answer = await new Promise<{ status: number; next?: string; type: string; body: Buffer }>((resolve, reject) => {
    const client = target.protocol === "https:" ? https : http;
    const request = client.get(
      target,
      {
        lookup: pinned,
        agent: false,
        signal: deadline,
        headers: {
          accept,
          "accept-encoding": "gzip, br",
          "accept-language": "en",
          "user-agent": "Mozilla/5.0 (compatible; ChumpsMotionLab/1.0; product page reader)",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const type = String(response.headers["content-type"] ?? "").toLowerCase();
        if (status >= 300 && status < 400 && response.headers.location) {
          response.destroy();
          resolve({ status, next: response.headers.location, type, body: Buffer.alloc(0) });
          return;
        }
        const coding = response.headers["content-encoding"];
        const stream =
          coding === "gzip" ? response.pipe(zlib.createGunzip()) : coding === "br" ? response.pipe(zlib.createBrotliDecompress()) : response;
        const parts: Buffer[] = [];
        let size = 0;
        const finish = () => resolve({ status, type, body: Buffer.concat(parts) });
        stream.on("data", (part: Buffer) => {
          size += part.length;
          parts.push(part);
          if (size > limit) {
            response.destroy();
            finish();
          }
        });
        stream.on("end", finish);
        stream.on("error", reject);
        response.on("error", reject);
      },
    );
    request.on("error", reject);
  }).catch((error: unknown) => {
    if (deadline.aborted) throw new PlainError("That site took too long to answer.");
    throw error instanceof PlainError ? error : new PlainError("That site did not answer.");
  });

  if (answer.next) {
    if (hops >= 4) throw new PlainError("That link redirects too many times.");
    return get(parseLink(new URL(answer.next, target).href), accept, limit, deadline, hops + 1);
  }
  if (answer.status >= 400) {
    throw new PlainError(
      answer.status === 404 ? "That page does not exist." : `That site refused the request (${answer.status}). Upload screenshots instead.`,
    );
  }
  return { url: target, type: answer.type, body: answer.body };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", copy: "©", reg: "®", trade: "™" };

function plain(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[\da-f]+|\w+);/gi, (whole, code: string) => {
      if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
      const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return point > 0 && point < 0x110000 ? String.fromCodePoint(point) : "";
    })
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
    found[m[1].toLowerCase()] = plain(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return found;
}

function pickName(host: string, title: string, siteName: string): string {
  if (siteName && siteName.length <= 32) return siteName;
  const label = host.replace(/^www\./, "").split(".")[0];
  const parts = title.split(/\s*[|–—·:•]\s*|\s+-\s+/).filter(Boolean);
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const match = parts.find((part) => squash(part) === squash(label));
  if (match) return match;
  const word = title.split(/\s+/).find((w) => squash(w) === squash(label));
  return word ?? label.charAt(0).toUpperCase() + label.slice(1);
}

const vivid = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) > 40;
};

export async function readSite(raw: string): Promise<SiteFacts> {
  const deadline = AbortSignal.timeout(12_000);
  const page = await get(parseLink(raw), "text/html,application/xhtml+xml", 2_000_000, deadline);
  if (!page.type.includes("html")) throw new PlainError("That link is not a web page. Upload images or a video instead.");

  const html = page.body.toString("utf8").replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ");
  const meta: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attributes(tag);
    const key = (a.property ?? a.name ?? "").toLowerCase();
    if (key && a.content && !meta[key]) meta[key] = a.content;
  }
  const title = plain(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "") || meta["og:title"] || "";
  const headings: string[] = [];
  for (const [, , inner] of html.matchAll(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const text = plain(inner);
    const words = text.split(" ").length;
    if (words >= 2 && words <= 14 && text.length < 110 && !headings.includes(text)) headings.push(text);
    if (headings.length >= 8) break;
  }
  const host = page.url.hostname.replace(/^www\./, "");
  const theme = meta["theme-color"]?.trim().toLowerCase() ?? "";
  const colour = /^#[0-9a-f]{3}$/.test(theme) ? `#${[...theme.slice(1)].map((ch) => ch + ch).join("")}` : theme;

  let picture: string | undefined;
  const share = meta["og:image:secure_url"] ?? meta["og:image"] ?? meta["twitter:image"];
  if (share) {
    try {
      const image = await get(parseLink(new URL(share, page.url).href), "image/png,image/jpeg,image/webp", 2_600_000, deadline);
      const type = image.type.match(/^image\/(png|jpeg|webp)/)?.[0];
      if (type && image.body.length > 800 && image.body.length <= 2_600_000) {
        picture = `data:${type};base64,${image.body.toString("base64")}`;
      }
    } catch {
      // The page is still useful without its share image.
    }
  }

  return {
    link: page.url.href,
    host,
    name: pickName(host, title, meta["og:site_name"] ?? meta["application-name"] ?? ""),
    title: title.slice(0, 200),
    description: (meta.description ?? meta["og:description"] ?? "").slice(0, 400),
    headings,
    colour: /^#[0-9a-f]{6}$/.test(colour) && vivid(colour) ? colour : undefined,
    picture,
  };
}
