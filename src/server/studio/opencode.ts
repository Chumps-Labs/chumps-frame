import { mkdtemp, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { EFFORTS, type AiModel, type Effort } from "@/api/studioTypes";
import { envFor, opencodeBin, run } from "./cli";
import { flatten, picturesIn, type Msg } from "./messages";

/** OpenCode, through its command line: its own plans, and every service the person has signed in to there. */

const isEffort = (value: string): value is Effort => (EFFORTS as readonly string[]).includes(value);

interface Listed {
  id: string;
  providerID: string;
  name?: string;
  api?: { url?: string };
  cost?: { input?: number; output?: number };
  capabilities?: { input?: { image?: boolean }; output?: { text?: boolean } };
  variants?: Record<string, unknown>;
}

const PLACES: Record<string, string> = { opencode: "OpenCode Zen", "opencode-go": "OpenCode Go", openrouter: "OpenRouter" };
const here = (url = "") => /^https?:\/\/(?:localhost|127\.|\[::1\])/i.test(url);

/** Without the person's own plug-ins (one was seen taking 13 GB just to list the models), and away from any project's settings. */
const plainly = (bin: string, args: string[], timeoutMs: number) => run(bin, [...args, "--pure"], { cwd: tmpdir(), env: envFor("opencode"), timeoutMs });

interface Own {
  mcp?: object;
  provider?: Record<string, { options?: { baseURL?: string } }>;
}

/** What the person has set up in OpenCode themselves: tools, and services of their own. */
async function ownSettings(): Promise<Own[]> {
  const found: Own[] = [];
  for (const file of ["opencode.json", "opencode.jsonc", "config.json"]) {
    try {
      const text = await readFile(join(homedir(), ".config", "opencode", file), "utf8");
      const plain = text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_m, kept: string) => kept ?? "").replace(/,(\s*[}\]])/g, "$1");
      found.push(JSON.parse(plain) as Own);
    } catch {
      // Not there, or not readable.
    }
  }
  return found;
}

/** `opencode models --verbose` prints a line "service/model" and then all it knows of it. */
export async function opencodeModels(): Promise<AiModel[]> {
  const bin = opencodeBin();
  if (!bin) return [];
  const [{ stdout }, own] = await Promise.all([plainly(bin, ["models", "--verbose"], 20_000), ownSettings()]);
  const urls = Object.assign({}, ...own.map((o) => o.provider ?? {})) as NonNullable<Own["provider"]>;
  const found = stdout.split(/^(?=[\w.-]+\/\S+\r?$)/m).flatMap((part): (AiModel & { rank: number })[] => {
    try {
      const m = JSON.parse(part.slice(part.indexOf("\n") + 1)) as Listed;
      if (m.capabilities?.output?.text === false) return [];
      const free = !m.cost?.input && !m.cost?.output;
      const local = here(m.api?.url || urls[m.providerID]?.options?.baseURL);
      const place = PLACES[m.providerID] ?? m.providerID;
      const pays = local ? "Runs on this computer." : free ? "Free, with a small allowance." : m.providerID === "opencode-go" ? "In your OpenCode Go plan." : `Billed by ${place} for what you use.`;
      return [
        {
          id: `${m.providerID}/${m.id}`,
          name: `${m.name ?? m.id}, ${place}`,
          note: `${pays}${m.capabilities?.input?.image ? "" : " It cannot see pictures, so it cannot look at its own frames."}`,
          efforts: Object.keys(m.variants ?? {}).filter(isEffort),
          ...(local && { local }),
          rank: m.providerID === "opencode-go" ? 0 : m.providerID === "opencode" ? 1 : m.providerID === "openrouter" ? 3 : 2,
        },
      ];
    } catch {
      return [];
    }
  });
  return found.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name)).map(({ rank: _rank, ...m }) => m);
}

/** The service's complaints in the log. OpenCode keeps asking again without a word, so they are only there. */
const complaints = (log: string) => [...log.matchAll(/message="stream error".*?error\.error="((?:[^"\\]|\\.)*)"/g)].map((m) => m[1].replace(/\\(.)/g, "$1").replace(/^AI_\w+Error:\s*/, ""));

/** After this many refusals in one go the answer is taken to be no. */
const PATIENCE = 4;

/** One answer, from an agent that may use no tool at all, in an empty folder of its own. */
export async function askOpencode(messages: Msg[], model: string, effort: Effort | "", signal?: AbortSignal): Promise<string> {
  const bin = opencodeBin();
  if (!bin) throw new Error("OpenCode is not installed.");
  if (!model) throw new Error("Pick a model for OpenCode in the menu beside Send.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-opencode-"));
  try {
    const { system, prompt, images } = flatten(messages);
    const files = await picturesIn(dir, images);
    const config = {
      agent: { chumps: { mode: "primary", prompt: `${system || "Answer exactly as asked."}\n\nGive the whole answer in your reply. You have no tools.`, permission: { "*": "deny" } } },
      // The tools a person has given OpenCode start with it every time, which takes seconds and is of no use here.
      mcp: Object.fromEntries((await ownSettings()).flatMap((o) => Object.keys(o.mcp ?? {})).map((name) => [name, { enabled: false }])),
    };
    const args = ["run", "--pure", "--format", "json", "--print-logs", "--agent", "chumps", "--model", model, "--title", "Chumps Frame", ...(effort ? ["--variant", effort] : []), ...files.flatMap((file) => ["--file", file])];
    const ran = await run(bin, args, {
      input: prompt,
      cwd: dir,
      env: { ...envFor("opencode"), OPENCODE_CONFIG_CONTENT: JSON.stringify(config) },
      signal,
      giveUp: (log) => complaints(log).length >= PATIENCE || /free usage limit reached/i.test(log),
    });
    const events = ran.stdout.split("\n").flatMap((line) => {
      try {
        return [JSON.parse(line) as { type?: string; sessionID?: string; part?: { text?: string }; error?: { data?: { message?: string }; message?: string; name?: string } }];
      } catch {
        return [];
      }
    });
    // It writes every question into its own history; these are not the person's.
    const session = events.find((e) => e.sessionID)?.sessionID ?? ran.stderr.match(/message=created id=(ses_\w+)/)?.[1];
    if (session) void plainly(bin, ["session", "delete", session], 20_000).catch(() => {});
    const text = events.flatMap((e) => (e.type === "text" && e.part?.text ? [e.part.text] : [])).join("");
    if (text.trim()) return text;
    if (/ProviderModelNotFoundError/.test(ran.stderr)) throw new Error(`OpenCode does not know a model called ${model}. Pick another in the menu beside Send.`);
    const event = events.findLast((e) => e.type === "error")?.error;
    const said = event?.data?.message ?? event?.message ?? complaints(ran.stderr).at(-1) ?? "";
    if (/free usage limit/i.test(said)) throw new Error("OpenCode's free models have given all they give for now. Pick another model in the menu beside Send, or take an OpenCode plan at opencode.ai.");
    throw new Error(`OpenCode: ${(said || `it gave no answer (exit ${ran.code})`).slice(0, 400)}`);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
