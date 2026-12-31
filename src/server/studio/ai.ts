import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { AI_SHORT } from "@/api/progress";
import { plainUrl, serviceAt, SERVICES } from "@/api/services";
import { EFFORTS, isKeyAi, KEY_AIS, type AiChoice, type AiModel, type AiProvider, type AiSettings, type Effort, type EngineAi, type KeyAi, type KeyChange, type ModelChoice } from "@/api/studioTypes";
import { askAnthropic } from "./anthropic";
import { agyBin, claudeBin, codexBin, envFor, opencodeBin, run } from "./cli";
import { politely } from "./limits";
import { DATA, QWEN, readJson, STUDIO, writeJson } from "./local";
import { dataUrl, flatten, picturesIn, type Msg } from "./messages";
import { antigravityModels, apiModels, chatgptModels, CLAUDE_MODELS, forgetModels, keyProblem, openCodeModels } from "./models";
import { askOpencode } from "./opencode";
import { startAsking, type Asking, type Session } from "./sessions";

export type { Msg } from "./messages";

/**
 * Who can plan a film here: the local Qwen model, a plan the person is signed in to
 * (Claude, ChatGPT, Antigravity or OpenCode, through its command-line tool), or any
 * service they give a key for.
 */

/* ---------------------------------------------------------------- settings */

interface Stored {
  keys?: Partial<Record<KeyAi, string>>;
  /** The address of "any other service". */
  url?: string;
  /** From before each service had a place of its own. */
  api?: { url: string; model?: string; key: string };
  /** From before every AI had a choice of model. */
  claudeModel?: "sonnet" | "opus";
  choices?: Partial<Record<EngineAi, { model: string; effort: Effort | "" }>>;
}

const SETTINGS = join(DATA, "ai.json");
/** When something was last changed here. */
let saved = 0;

/** A key saved when there was one place for all of them moves to its own service. */
async function settings(): Promise<Stored> {
  const { api, ...s } = (await readJson<Stored>(SETTINGS)) ?? {};
  if (!api) return s;
  const ai = serviceAt(api.url);
  const { api: old, ...choices } = s.choices ?? {};
  const choice = old ?? (api.model ? { model: api.model, effort: "" as const } : undefined);
  return { ...s, keys: { ...(api.key && { [ai]: api.key }), ...s.keys }, ...(ai === "api" && { url: api.url }), choices: { ...choices, ...(choice && { [ai]: choice }) } };
}

const addressOf = (ai: KeyAi, s: Stored) => (ai === "api" ? (s.url ?? "") : SERVICES[ai].url);
const isHere = (url: string) => /^https?:\/\/(?:localhost|127\.|\[::1\])/i.test(url);

export async function readSettings(): Promise<AiSettings> {
  const s = await settings();
  return { keys: Object.fromEntries(KEY_AIS.map((ai) => [ai, Boolean(s.keys?.[ai])])) as AiSettings["keys"], url: s.url ?? "" };
}

/** Saves a key or a choice of model. A key is shown to its service first; what is wrong with it comes back in words. */
export async function saveSettings(next: { key?: KeyChange; choice?: AiChoice }): Promise<string> {
  const s = await settings();
  if (next.key) {
    const { ai, remove } = next.key;
    const url = ai === "api" ? plainUrl(next.key.url ?? s.url ?? "") : SERVICES[ai].url;
    const same = url === addressOf(ai, s);
    const key = remove ? "" : next.key.key?.trim() || (same ? (s.keys?.[ai] ?? "") : "");
    if (!remove && url) {
      const problem = await keyProblem(url, key);
      if (problem) return problem;
    }
    s.keys = { ...s.keys, [ai]: key || undefined };
    if (ai === "api") s.url = remove ? undefined : url || undefined;
    // Another address has other models.
    if (remove || !same) s.choices = { ...s.choices, [ai]: undefined };
  }
  if (next.choice) s.choices = { ...s.choices, [next.choice.ai]: { model: next.choice.model.trim(), effort: next.choice.effort } };
  await writeJson(SETTINGS, s);
  saved = Date.now();
  cache = null;
  looking = null;
  return "";
}

/** What to ask with before the person has picked. Where most models are billed or tiny, nothing is taken for granted. */
function first(ai: EngineAi, models: AiModel[]): string {
  if (ai === "openrouter" || ai === "api") return "";
  if (ai === "opencode") return models[0]?.id.startsWith("opencode-go/") ? models[0].id : "";
  const best =
    ai === "anthropic"
      ? models.find((m) => /opus/.test(m.id))
      : ai === "openai"
        ? (models.find((m) => /^gpt-\d+(?:\.\d+)?$/.test(m.id)) ?? models.find((m) => m.id.startsWith("gpt-")))
        : ai === "google"
          ? models.filter((m) => /^gemini-\d/.test(m.id) && !/flash|lite|nano|preview|exp/.test(m.id)).sort((a, b) => b.id.localeCompare(a.id, "en", { numeric: true }))[0]
          : undefined;
  return (best ?? models[0])?.id ?? "";
}

/** The model and effort to ask with: what a film was begun with, what was last picked on this computer if it is still offered, or else what suits this work. */
async function chosen(ai: EngineAi, models: AiModel[], own?: ModelChoice): Promise<{ model: string; effort: Effort | ""; efforts: Effort[]; local: boolean; picked: boolean }> {
  const s = await settings();
  const picked = s.choices?.[ai];
  // A service with hundreds of models takes a name it does not list, too.
  const known = (id?: string) => id && (!models.length || isKeyAi(ai) || models.some((m) => m.id === id));
  const theirs = own?.model && (ai !== "qwen" || known(own.model)) ? own.model : [picked?.model, ai === "claude" ? s.claudeModel : undefined].find(known);
  const model = theirs ?? first(ai, models);
  const efforts = models.find((m) => m.id === model)?.efforts ?? [];
  const free = ai === "qwen" || ai === "opencode" || isKeyAi(ai);
  const wanted = own ? own.effort : picked?.effort;
  const effort = wanted && (efforts.includes(wanted) || !efforts.length) ? wanted : free || !efforts.length ? "" : efforts.includes("medium") ? "medium" : efforts[0];
  const local = ai === "qwen" || Boolean(models.find((m) => m.id === model)?.local) || (ai === "api" && isHere(s.url ?? ""));
  return { model, effort, efforts, local, picked: Boolean(theirs) };
}
const modelsOf = async (ai: EngineAi): Promise<AiModel[]> => {
  if (ai === "chatgpt") return chatgptModels();
  if (ai === "claude") return CLAUDE_MODELS;
  if (ai === "antigravity") return antigravityModels();
  if (ai === "opencode") return openCodeModels();
  if (ai === "claude-custom") return customModels();
  if (ai === "qwen") return qwenModels();
  const s = await settings();
  const url = addressOf(ai, s);
  return url && (s.keys?.[ai] || ai === "api") ? apiModels(url, s.keys?.[ai]) : [];
};
const choiceOf = async (ai: EngineAi, own?: ModelChoice) => chosen(ai, await modelsOf(ai), own);

/** Whether an AI, with the model picked for it, runs on this computer: there is room for one film at a time then. */
export const runsHere = async (ai: EngineAi, own?: ModelChoice): Promise<boolean> => ai === "qwen" || (await choiceOf(ai, own)).local;

const NOT_OFFERED = "does not offer";
const notOffered = (who: string, model: string, left: AiModel[]) =>
  `${who} ${NOT_OFFERED} ${model} at the moment${left.length ? `; it offers ${left.slice(0, 8).map((m) => m.name).join(", ")}` : ""}. Pick another model in the menu beside Send, then send “continue”.`;
/** Trouble that only the person can end: asking again, or going on without the answer, would not help. */
export const needsThem = (message: string) => message.includes("reached its limit") || message.includes(NOT_OFFERED);

/** What a film is made with, settled as it begins. A model picked later, for another film, does not reach it, and nobody's pick is swapped for them. */
export async function settle(ai: EngineAi, own?: ModelChoice): Promise<ModelChoice & { picked: boolean }> {
  const models = await modelsOf(ai);
  if (own?.model && models.length && ai !== "qwen" && !isKeyAi(ai) && !models.some((m) => m.id === own.model)) throw new Error(notOffered(`${AI_SHORT[ai].charAt(0).toUpperCase()}${AI_SHORT[ai].slice(1)}`, own.model, models));
  const { model, effort, picked } = await chosen(ai, models, own);
  return { model, effort, picked };
}

/* ---------------------------------------------------------------- who is ready */

/** The model server's first model, or null when nothing answers. */
export async function qwenModel(): Promise<string | null> {
  try {
    const answer = await fetch(`${QWEN}/models`, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    const data = (await answer.json()) as { data?: { id?: string }[] };
    return data.data?.[0]?.id ?? null;
  } catch {
    return null;
  }
}

const QWEN_START = process.env.CHUMPS_QWEN_START || "D:/llama/qwen4/scripts/start.ps1";

/** The local server serves one model. Left alone, each step of the work thinks as much as it needs. */
const qwenModels = async (): Promise<AiModel[]> => {
  const id = await qwenModel();
  return id ? [{ id, name: id, efforts: ["low", "medium", "high"] }] : [];
};

type Found = Omit<AiProvider, "models" | "model" | "effort" | "local">;

async function qwen(): Promise<Found> {
  const model = await qwenModel();
  return {
    id: "qwen",
    name: "Qwen on this PC",
    ready: Boolean(model),
    note: model
      ? `Free and private. ${model} is running.`
      : existsSync(/*turbopackIgnore: true*/ QWEN_START)
        ? `Not running. Start it with ${QWEN_START.replaceAll("/", "\\")}`
        : "Not running. Start your local model server.",
  };
}

async function claude(): Promise<Found> {
  const base = { id: "claude" as const, name: "Claude plan" };
  const bin = claudeBin();
  if (!bin) return { ...base, ready: false, note: "Install Claude Code, then run: claude auth login" };
  try {
    // Restricted, like the real call: otherwise a key in your settings files would count as signed in.
    const { stdout } = await run(bin, ["--restricted", "auth", "status"], { env: envFor("claude"), timeoutMs: 20_000 });
    const loggedIn = (JSON.parse(stdout) as { loggedIn?: boolean }).loggedIn;
    return loggedIn
      ? { ...base, ready: true, note: "Signed in. Uses your Claude plan." }
      : { ...base, ready: false, note: "Not signed in. Run once in a terminal: claude auth login" };
  } catch {
    return { ...base, ready: false, note: "Claude Code did not answer. Run: claude auth status" };
  }
}

/** Some people point Claude Code at another company. That is offered too, plainly named. */
/** The models a person's own Claude Code settings name for another company. */
async function customModels(): Promise<AiModel[]> {
  const file = await readJson<{ env?: Record<string, string> }>(join(homedir(), ".claude", "settings.json")).catch(() => null);
  const named = (["SONNET", "OPUS", "HAIKU"] as const).flatMap((kind) => {
    const id = file?.env?.[`ANTHROPIC_DEFAULT_${kind}_MODEL`];
    return id ? [{ id: kind.toLowerCase(), name: id, efforts: [...EFFORTS] }] : [];
  });
  return named.length ? named : [{ id: "", name: file?.env?.ANTHROPIC_MODEL ?? "The one in your settings", efforts: [...EFFORTS] }];
}

/** Google Antigravity, through its command line. */
async function antigravity(): Promise<Found | null> {
  if (!agyBin()) return null;
  const models = await antigravityModels();
  return { id: "antigravity", name: "Antigravity plan", ready: models.length > 0, note: models.length ? "Signed in. Uses your Antigravity plan." : "Not signed in. Run once in a terminal: agy login" };
}

async function claudeCustom(): Promise<Found | null> {
  if (!claudeBin()) return null;
  const file = await readJson<{ env?: Record<string, string> }>(join(homedir(), ".claude", "settings.json")).catch(() => null);
  const base = file?.env?.ANTHROPIC_BASE_URL;
  if (!base) return null;
  let host: string;
  try {
    host = new URL(base).host;
  } catch {
    return null;
  }
  if (/(^|\.)anthropic\.com$/.test(host)) return null;
  const model = file?.env?.ANTHROPIC_DEFAULT_SONNET_MODEL || file?.env?.ANTHROPIC_MODEL;
  return {
    id: "claude-custom",
    name: host.includes("openrouter") ? "OpenRouter (Claude Code)" : `Claude Code via ${host}`,
    ready: true,
    note: `Your Claude Code settings send this to ${host}${model ? ` (${model})` : ""}. It may bill you for each film.`,
  };
}

async function chatgpt(): Promise<Found> {
  const base = { id: "chatgpt" as const, name: "ChatGPT plan" };
  const bin = codexBin();
  if (!bin) return { ...base, ready: false, note: "Install Codex, then run: codex login" };
  try {
    const ran = await run(bin, ["login", "status"], { env: envFor("codex"), timeoutMs: 20_000 });
    const said = `${ran.stdout} ${ran.stderr}`;
    if (ran.code !== 0 || !/logged in/i.test(said) || /not logged in/i.test(said)) return { ...base, ready: false, note: "Not signed in. Run once: codex login" };
    return /api key/i.test(said)
      ? { ...base, ready: true, note: "Codex is signed in with an API key, so each film is billed." }
      : { ...base, ready: true, note: "Signed in. Uses your ChatGPT plan through Codex." };
  } catch {
    return { ...base, ready: false, note: "Codex did not answer. Run: codex login status" };
  }
}

/** OpenCode, with its own plans and every service signed in to there. */
async function opencode(): Promise<Found> {
  const base = { id: "opencode" as const, name: "OpenCode plan" };
  if (!opencodeBin()) return { ...base, ready: false, note: "Install OpenCode from opencode.ai, then run: opencode auth login" };
  const models = await openCodeModels();
  if (!models.length) return { ...base, ready: false, note: "Not signed in. Run once in a terminal: opencode auth login" };
  const { model } = await chosen("opencode", models);
  const picked = models.find((m) => m.id === model);
  return { ...base, ready: Boolean(model), note: picked ? (picked.note ?? "Signed in.") : `Signed in. Pick one of its ${models.length} models.` };
}

/** One service asked with the person's own key. */
async function byKey(ai: KeyAi): Promise<Found> {
  const s = await settings();
  const url = addressOf(ai, s);
  const name = ai === "api" ? "Any other service" : SERVICES[ai].name;
  const has = ai === "api" ? Boolean(url) : Boolean(s.keys?.[ai]);
  if (!has) return { id: ai, name, ready: false, note: ai === "api" ? "Groq, DeepSeek, xAI, Mistral, or a server of your own." : "Paste your API key to use it." };
  const { model } = await choiceOf(ai);
  let host = name;
  if (ai === "api") {
    try {
      host = new URL(url).host;
    } catch {}
  }
  return { id: ai, name, ready: Boolean(model), note: !model ? `${ai === "api" ? `${host} is saved` : "Your key is saved"}. Pick a model.` : isHere(url) ? `${host}, on this computer.` : `Your key is saved. ${host} bills you for what you use.` };
}

let cache: { at: number; list: AiProvider[] } | null = null;
let looking: Promise<AiProvider[]> | null = null;
const LAST = join(STUDIO, "providers.json");

/**
 * Who can plan a film now. Asking every tool takes seconds, so a page gets the last known list at once and the new one with
 * its next question; only a menu that was just opened, or a key that was just saved, waits for the answer itself.
 */
export async function providers(fresh = false): Promise<{ list: AiProvider[]; checking: boolean }> {
  const known = cache?.list ?? (fresh ? null : await readJson<AiProvider[]>(LAST).catch(() => null));
  const old = !cache || Date.now() - cache.at > 20_000;
  if (!fresh && known && !old) return { list: known, checking: false };
  const asked = (looking ??= look().finally(() => (looking = null)));
  if (!fresh && known) {
    asked.catch(() => {});
    return { list: known, checking: true };
  }
  return { list: await asked, checking: false };
}

async function look(): Promise<AiProvider[]> {
  const started = Date.now();
  const found = (await Promise.all([qwen(), chatgpt(), claude(), antigravity(), opencode(), claudeCustom(), ...KEY_AIS.map(byKey)])).filter((p): p is Found => p !== null);
  const list = await Promise.all(found.map(async (p): Promise<AiProvider> => { const models = await modelsOf(p.id); return { ...p, models, ...(await chosen(p.id, models)) }; }));
  // A key or a model saved meanwhile is not in this answer.
  cache = { at: saved > started ? 0 : Date.now(), list };
  await writeJson(LAST, list).catch(() => {});
  return list;
}

/** How much a question needs of the thinking that the person picked: all of it if not said. "less" is for work that is one of many, "least" for a small question. */
export type Need = "least" | "less";
async function askingWith(ai: EngineAi, need?: Need, made?: ModelChoice) {
  const { model, effort, efforts } = await choiceOf(ai, made);
  const at = effort ? efforts.indexOf(effort) : -1;
  if (!need || at < 0) return { model, effort };
  const middle = efforts.indexOf("medium");
  return { model, effort: efforts[need === "least" ? 0 : Math.max(0, middle < 0 ? at - 1 : Math.min(at - 1, middle))] };
}

/** The model name the engine is told. It only matters for the local server. */
export async function modelName(ai: EngineAi, made?: ModelChoice): Promise<string> {
  return (await choiceOf(ai, made)).model || ai;
}
/** How hard a server that takes the setting should think, when the person said so. */
export const effortOf = async (ai: EngineAi, made?: ModelChoice): Promise<Effort | ""> => (await choiceOf(ai, made)).effort;

/* ---------------------------------------------------------------- asking */

const tail = (text: string) => text.trim().split("\n").slice(-4).join(" ").slice(0, 600);

async function askClaude(messages: Msg[], custom: boolean, signal?: AbortSignal, need?: Need, made?: ModelChoice): Promise<string> {
  const bin = claudeBin();
  if (!bin) throw new Error("Claude Code is not installed.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-claude-"));
  try {
    const { system, prompt, images } = flatten(messages);
    await writeFile(join(dir, "system.md"), system || "Answer exactly as asked.");
    const blocks = images.flatMap((url) => {
      const m = dataUrl(url);
      return m ? [{ type: "image", source: { type: "base64", media_type: m.type, data: m.data } }] : [];
    });
    const input = `${JSON.stringify({ type: "user", message: { role: "user", content: [{ type: "text", text: prompt }, ...blocks] } })}\n`;
    const args = [
      "-p",
      // Restricted mode ignores your settings files (and any custom endpoint in them); safe mode keeps them.
      custom ? "--safe-mode" : "--restricted",
      "--tools", "",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--disable-slash-commands",
      "--system-prompt-file", join(dir, "system.md"),
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--verbose",
    ];
    const { model, effort } = await askingWith(custom ? "claude-custom" : "claude", need, made);
    if (model) args.push("--model", model);
    if (effort) args.push("--effort", effort);
    const ran = await run(bin, args, { input, cwd: dir, env: envFor(custom ? "claude-custom" : "claude"), signal });
    const result = ran.stdout
      .split("\n")
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as { type?: string; is_error?: boolean; result?: string }];
        } catch {
          return [];
        }
      })
      .findLast((event) => event.type === "result");
    if (!result) throw new Error(`Claude stopped: ${tail(ran.stderr || ran.stdout) || `exit ${ran.code}`}`);
    if (result.is_error) throw new Error(`Claude: ${result.result || "it reported an error"}`);
    return result.result ?? "";
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The service's own words from an error. Codex repeats the whole request before them, so only its error lines count. */
function complaint(output: string): string {
  const lines = output.split("\n").map((l) => l.trim()).filter((l) => /^(?:\d{4}-\S+\s+)?(?:ERROR|error|stream error|warning: .*(?:limit|denied))\b/i.test(l));
  const said = [...new Set(lines.map((l) => l.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\(.)/g, "$1") ?? l.replace(/^.*?\bERROR:?\s*/i, "")))];
  return said.slice(-2).join(" ").slice(0, 400) || tail(output).slice(0, 300);
}

// Codex is used only as a model: it gets no shell, browser, apps or other tools.
const NO_TOOLS = ["shell_tool", "unified_exec", "browser_use", "browser_use_external", "browser_use_full_cdp_access", "computer_use", "apps", "plugins", "multi_agent", "image_generation", "in_app_browser"];

async function askCodex(messages: Msg[], signal?: AbortSignal, need?: Need, made?: Session["made"], again = true): Promise<string> {
  const bin = codexBin();
  if (!bin) throw new Error("Codex is not installed.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-codex-"));
  try {
    const { system, prompt, images } = flatten(messages);
    const files = await picturesIn(dir, images);
    const answer = join(dir, "answer.txt");
    const { model, effort } = await askingWith("chatgpt", need, made);
    const args = [
      "exec",
      "--skip-git-repo-check",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--sandbox", "read-only",
      "--color", "never",
      ...NO_TOOLS.flatMap((feature) => ["--disable", feature]),
      // Only what was picked here: a model named in your Codex settings may belong to another provider.
      ...(effort ? ["-c", `model_reasoning_effort="${effort}"`] : []),
      ...(process.env.CHUMPS_CODEX_MODEL || model ? ["-m", process.env.CHUMPS_CODEX_MODEL || model] : []),
      ...files.flatMap((file) => ["-i", join(dir, file)]),
      "-C", dir,
      "-o", answer,
      "-",
    ];
    const input = `${system}\n\nAnswer in your reply. Do not run commands, search, or edit files.\n\n---\n\n${prompt}`;
    const ran = await run(bin, args, { input, cwd: dir, env: envFor("codex"), signal });
    const text = await readFile(answer, "utf8").catch(() => "");
    if (ran.code !== 0 || !text.trim()) {
      const said = complaint(ran.stderr || ran.stdout);
      // What a plan offers changes, for one when its allowance runs low; Codex has the new list after such an answer.
      if (/not supported when using|model_not_found/i.test(ran.stderr)) {
        const name = (await chatgptModels()).find((m) => m.id === model)?.name ?? model;
        forgetModels("chatgpt");
        cache = null;
        const left = await chatgptModels();
        // A model the app took by itself gives way to the next one on offer, for the rest of the film. One that a person picked is never swapped for them.
        if (made && !made.picked && again && left.length && left[0].id !== model) {
          Object.assign(made, await settle("chatgpt"));
          return await askCodex(messages, signal, need, made, false);
        }
        throw new Error(notOffered("Your ChatGPT plan", name, left));
      }
      throw new Error(`ChatGPT (Codex): ${said || `exit ${ran.code}`}`);
    }
    return text;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Antigravity is an agent too: it is asked in an empty folder of its own, may run nothing, and pictures are files beside it. */
async function askAntigravity(messages: Msg[], signal?: AbortSignal, need?: Need, made?: ModelChoice): Promise<string> {
  const bin = agyBin();
  if (!bin) throw new Error("Antigravity's command line is not installed.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-agy-"));
  try {
    const { system, prompt, images } = flatten(messages);
    const files = await picturesIn(dir, images);
    const { model, effort } = await askingWith("antigravity", need, made);
    const look = files.length ? `First look at ${files.join(" and ")} in this folder with view_file; use no other tool.` : "Use no tools.";
    const text = `${system}\n\n${look} Give the whole answer in your reply. Do not write files, run commands or search.\n\n---\n\n${prompt}`;
    const input = `${JSON.stringify({ event: "user", message: { role: "user", content: [{ type: "text", text }] } })}\n`;
    const args = ["--model", effort ? `${model}-${effort}` : model, "--input-format", "stream-json", "--output-format", "stream-json", "--sandbox", "--disable-slash-commands", "--print="];
    const ran = await run(bin, args, { input, cwd: dir, env: envFor("antigravity"), signal });
    const result = ran.stdout
      .split("\n")
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as { event?: string; result?: { status?: string; response?: string; error?: string } }];
        } catch {
          return [];
        }
      })
      .findLast((e) => e.event === "result")?.result;
    if (!result || result.status !== "SUCCESS" || !result.response?.trim()) throw new Error(`Antigravity: ${result?.error || complaint(ran.stderr || "it gave no answer")}`);
    return result.response;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Reads an OpenAI-style stream line by line, counting words as they come. */
export function countStream(asking: Asking, answer: (content: string) => void = () => {}) {
  let rest = "";
  const decoder = new TextDecoder();
  const take = (line: string) => {
    const data = line.replace(/^data:\s*/, "").trim();
    if (!line.startsWith("data:") || !data || data === "[DONE]") return;
    try {
      const choice = (JSON.parse(data) as { choices?: { delta?: { content?: string; reasoning_content?: string }; message?: { content?: string } }[] }).choices?.[0];
      const content = choice?.delta?.content ?? choice?.message?.content ?? "";
      asking.thought += choice?.delta?.reasoning_content?.length ?? 0;
      asking.wrote += content.length;
      if (content) answer(content);
    } catch {
      // A line that is not JSON is passed over.
    }
  };
  return {
    push(chunk: Uint8Array) {
      const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
      rest = lines.pop() ?? "";
      lines.forEach(take);
    },
    end: () => take(rest),
  };
}

/** One request to an OpenAI-style service. They differ in the settings they take: one that objects is asked again without it. */
export async function askService(url: string, key: string | undefined, body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
  const post = (sent: Record<string, unknown>) =>
    fetch(`${url}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) }, body: JSON.stringify(sent), signal });
  const sent = { ...body };
  for (;;) {
    const answer = await post(sent);
    if (answer.status !== 400) return answer;
    const said = await answer.text();
    // Newer models take the length of an answer under another name.
    if ("max_tokens" in sent && /max_completion_tokens/.test(said)) {
      sent.max_completion_tokens = sent.max_tokens;
      delete sent.max_tokens;
    } else if ("reasoning_effort" in sent && /reasoning|effort|unrecogni[sz]ed|unknown|unsupported|extra/i.test(said)) delete sent.reasoning_effort;
    else if ("temperature" in sent && /temperature/i.test(said)) delete sent.temperature;
    else return new Response(said, { status: 400 });
  }
}

/** A streamed OpenAI-style request, collected into one string. */
async function askServer(url: string, key: string | undefined, body: Record<string, unknown>, signal?: AbortSignal, asking: Asking = { since: 0, thought: 0, wrote: 0 }): Promise<string> {
  const answer = await askService(url, key, { ...body, stream: true }, signal);
  if (!answer.ok || !answer.body) throw new Error(`The model answered ${answer.status}: ${(await answer.text()).slice(0, 300)}`);
  let text = "";
  const stream = countStream(asking, (content) => (text += content));
  for await (const chunk of answer.body as unknown as AsyncIterable<Uint8Array>) stream.push(chunk);
  stream.end();
  return text;
}

/**
 * One answer from whichever AI the person chose. `need` is for answers that
 * long thinking would be wasted on; `watch` lets a run show the words arriving.
 */
export async function complete(ai: EngineAi, messages: Msg[], o: { signal?: AbortSignal; need?: Need; watch?: Session } = {}): Promise<string> {
  // The engine asks again after a failure; by then another model would answer in the place of the one that was picked.
  if (o.watch?.over) throw new Error(o.watch.over);
  const asking = o.watch ? startAsking(o.watch) : undefined;
  const made = o.watch?.made;
  try {
    if (ai === "claude" || ai === "claude-custom") return await politely(ai, o.watch, o.signal, () => askClaude(messages, ai === "claude-custom", o.signal, o.need, made));
    if (ai === "chatgpt") return await politely(ai, o.watch, o.signal, () => askCodex(messages, o.signal, o.need, made));
    if (ai === "antigravity") return await politely(ai, o.watch, o.signal, () => askAntigravity(messages, o.signal, o.need, made));
    const { model, effort } = await askingWith(ai, o.need, made);
    if (ai === "opencode") return await politely(ai, o.watch, o.signal, () => askOpencode(messages, model, effort, o.signal));
    if (ai === "qwen") return await askServer(QWEN, undefined, { model, messages, reasoning_effort: o.need === "least" ? "off" : effort || "low", temperature: 0.4 }, o.signal, asking);
    const s = await settings();
    const [url, key] = [addressOf(ai, s), s.keys?.[ai]];
    if (!url || (!key && ai !== "api")) throw new Error(`${ai === "api" ? "No address is saved" : `No key for ${SERVICES[ai].name} is saved`}. Add one in the menu beside Send.`);
    if (!model) throw new Error("Pick a model in the menu beside Send.");
    if (ai === "anthropic") return await politely(ai, o.watch, o.signal, () => askAnthropic(key!, model, effort, messages, o.signal, asking));
    return await politely(ai, o.watch, o.signal, () => askServer(url, key, { model, messages, ...(effort && { reasoning_effort: effort }) }, o.signal, asking));
  } catch (error) {
    if (o.watch && (error as Error).message.includes(NOT_OFFERED)) o.watch.over = (error as Error).message;
    throw error;
  } finally {
    if (o.watch && o.watch.asking === asking) o.watch.asking = undefined;
  }
}

/** The JSON object in an answer, past any thinking and code fences. */
export function jsonIn(text: string): unknown {
  const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
  const [a, b] = [body.indexOf("{"), body.lastIndexOf("}")];
  if (a < 0 || b < a) throw new Error("The answer had no JSON in it.");
  return JSON.parse(body.slice(a, b + 1));
}
