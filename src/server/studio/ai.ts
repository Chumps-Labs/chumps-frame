import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { AiProvider, AiSettings, EngineAi } from "@/api/studioTypes";
import { claudeBin, codexBin, envFor, run } from "./cli";
import { DATA, QWEN, readJson, writeJson } from "./local";

/**
 * Who can plan a film here: the local Qwen model, the person's Claude or ChatGPT
 * plan (through the command-line tool they are signed in to), or any
 * OpenAI-compatible API they give a key for.
 */

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string } };
export interface Msg {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

/* ---------------------------------------------------------------- settings */

interface Stored {
  api?: { url: string; model: string; key: string };
  claudeModel?: "sonnet" | "opus";
}

const SETTINGS = join(DATA, "ai.json");
const settings = async () => (await readJson<Stored>(SETTINGS)) ?? {};

export async function readSettings(): Promise<AiSettings> {
  const s = await settings();
  return {
    api: { url: s.api?.url ?? "", model: s.api?.model ?? "", hasKey: Boolean(s.api?.key) },
    claudeModel: s.claudeModel ?? "sonnet",
  };
}

export async function saveSettings(next: { api?: { url: string; model: string; key?: string }; claudeModel?: "sonnet" | "opus" }) {
  const s = await settings();
  if (next.claudeModel) s.claudeModel = next.claudeModel;
  if (next.api) {
    const { url, model, key } = next.api;
    // An empty key field keeps the key already saved for the same address.
    s.api = url.trim()
      ? { url: url.trim().replace(/\/$/, ""), model: model.trim(), key: key?.trim() || (s.api?.url === url.trim() ? s.api.key : "") }
      : undefined;
  }
  await writeJson(SETTINGS, s);
  cache = null;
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

async function qwen(): Promise<AiProvider> {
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

async function claude(): Promise<AiProvider> {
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
async function claudeCustom(): Promise<AiProvider | null> {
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

async function chatgpt(): Promise<AiProvider> {
  const base = { id: "chatgpt" as const, name: "ChatGPT plan" };
  const bin = codexBin();
  if (!bin) return { ...base, ready: false, note: "Install Codex, then run: codex login" };
  try {
    const ran = await run(bin, ["login", "status"], { env: envFor("codex"), timeoutMs: 20_000 });
    const said = `${ran.stdout} ${ran.stderr}`;
    if (ran.code !== 0 || !/logged in/i.test(said)) return { ...base, ready: false, note: "Not signed in. Run once: codex login" };
    return /api key/i.test(said)
      ? { ...base, ready: true, note: "Codex is signed in with an API key, so each film is billed." }
      : { ...base, ready: true, note: "Signed in. Uses your ChatGPT plan through Codex." };
  } catch {
    return { ...base, ready: false, note: "Codex did not answer. Run: codex login status" };
  }
}

async function api(): Promise<AiProvider> {
  const s = await settings();
  const ready = Boolean(s.api?.url && s.api.model);
  let host = s.api?.url ?? "";
  try {
    host = new URL(host).host;
  } catch {}
  return {
    id: "api",
    name: "Your own API key",
    ready,
    note: ready ? `${s.api!.model} at ${host}. Billed by that service.` : "Add an address, model and key in Settings.",
  };
}

let cache: { at: number; list: AiProvider[] } | null = null;

export async function providers(fresh = false): Promise<AiProvider[]> {
  if (!fresh && cache && Date.now() - cache.at < 20_000) return cache.list;
  const list = (await Promise.all([qwen(), claude(), chatgpt(), api(), claudeCustom()])).filter((p): p is AiProvider => p !== null);
  cache = { at: Date.now(), list };
  return list;
}

/** The model name the engine is told. It only matters for the local server and the API. */
export async function modelName(ai: EngineAi): Promise<string> {
  if (ai === "qwen") return (await qwenModel()) ?? "qwen";
  if (ai === "api") return (await settings()).api?.model ?? "model";
  if (ai === "claude") return `claude-${(await settings()).claudeModel ?? "sonnet"}`;
  return ai;
}

/** Where a qwen or API request goes, and with which key. */
export async function endpoint(ai: "qwen" | "api"): Promise<{ url: string; key?: string }> {
  if (ai === "qwen") return { url: QWEN };
  const s = await settings();
  if (!s.api) throw new Error("No API address is saved. Add one in Settings.");
  return { url: s.api.url, key: s.api.key || undefined };
}

/* ---------------------------------------------------------------- asking */

const textOf = (content: Msg["content"]) =>
  typeof content === "string" ? content : content.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");

/** Command-line tools take one prompt, so a conversation is laid out as one. */
function flatten(messages: Msg[]) {
  const system = messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");
  const images = messages.flatMap((m) => (Array.isArray(m.content) ? m.content.flatMap((p) => (p.type === "image_url" ? [p.image_url.url] : [])) : []));
  const prompt = messages
    .filter((m) => m.role !== "system")
    .map((m) => (m.role === "assistant" ? `<your_previous_answer>\n${textOf(m.content)}\n</your_previous_answer>` : textOf(m.content)))
    .join("\n\n");
  return { system, prompt, images };
}

const dataUrl = (url: string) => url.match(/^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=]+)$/);

const tail = (text: string) => text.trim().split("\n").slice(-4).join(" ").slice(0, 600);

async function askClaude(messages: Msg[], custom: boolean, signal?: AbortSignal): Promise<string> {
  const bin = claudeBin();
  if (!bin) throw new Error("Claude Code is not installed.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-claude-"));
  try {
    const { system, prompt, images } = flatten(messages);
    await writeFile(join(dir, "system.md"), system || "Answer exactly as asked.");
    const blocks = images.flatMap((url) => {
      const m = dataUrl(url);
      return m ? [{ type: "image", source: { type: "base64", media_type: m[1], data: m[2] } }] : [];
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
    if (!custom) args.push("--model", (await settings()).claudeModel ?? "sonnet", "--effort", "medium");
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

/** The service's own words from an error, or the last few lines. */
const complaint = (output: string) => output.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1]?.replace(/\\(.)/g, "$1") ?? tail(output);

// Codex is used only as a model: it gets no shell, browser, apps or other tools.
const NO_TOOLS = ["shell_tool", "unified_exec", "browser_use", "browser_use_external", "browser_use_full_cdp_access", "computer_use", "apps", "plugins", "multi_agent", "image_generation", "in_app_browser"];

async function askCodex(messages: Msg[], signal?: AbortSignal): Promise<string> {
  const bin = codexBin();
  if (!bin) throw new Error("Codex is not installed.");
  const dir = await mkdtemp(join(tmpdir(), "chumps-codex-"));
  try {
    const { system, prompt, images } = flatten(messages);
    const files: string[] = [];
    for (const [i, url] of images.entries()) {
      const m = dataUrl(url);
      if (!m) continue;
      const file = join(dir, `image-${i + 1}.${m[1] === "image/png" ? "png" : "jpg"}`);
      await writeFile(file, Buffer.from(m[2], "base64"));
      files.push(file);
    }
    const answer = join(dir, "answer.txt");
    const args = [
      "exec",
      "--skip-git-repo-check",
      "--ephemeral",
      "--ignore-user-config",
      "--ignore-rules",
      "--sandbox", "read-only",
      "--color", "never",
      ...NO_TOOLS.flatMap((feature) => ["--disable", feature]),
      // Codex's own default model: a model named in your settings may belong to another provider.
      "-c", 'model_reasoning_effort="medium"',
      ...(process.env.CHUMPS_CODEX_MODEL ? ["-m", process.env.CHUMPS_CODEX_MODEL] : []),
      ...files.flatMap((file) => ["-i", file]),
      "-C", dir,
      "-o", answer,
      "-",
    ];
    const input = `${system}\n\nAnswer in your reply. Do not run commands, search, or edit files.\n\n---\n\n${prompt}`;
    const ran = await run(bin, args, { input, cwd: dir, env: envFor("codex"), signal });
    const text = await readFile(answer, "utf8").catch(() => "");
    if (ran.code !== 0 || !text.trim()) throw new Error(`ChatGPT (Codex): ${complaint(ran.stderr || ran.stdout) || `exit ${ran.code}`}`);
    return text;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A streamed OpenAI-style request, collected into one string. */
async function askServer(url: string, key: string | undefined, body: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
  const answer = await fetch(`${url}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) },
    body: JSON.stringify({ ...body, stream: true }),
    signal,
  });
  if (!answer.ok || !answer.body) throw new Error(`The model answered ${answer.status}: ${(await answer.text()).slice(0, 300)}`);
  let text = "";
  let rest = "";
  const decoder = new TextDecoder();
  const take = (line: string) => {
    const data = line.replace(/^data:\s*/, "").trim();
    if (!line.startsWith("data:") || !data || data === "[DONE]") return;
    const choice = (JSON.parse(data) as { choices?: { delta?: { content?: string }; message?: { content?: string } }[] }).choices?.[0];
    text += choice?.delta?.content ?? choice?.message?.content ?? "";
  };
  for await (const chunk of answer.body as unknown as AsyncIterable<Uint8Array>) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    lines.forEach(take);
  }
  take(rest);
  return text;
}

/** One answer from whichever AI the person chose. `quick` is for short answers where long thinking is waste. */
export async function complete(ai: EngineAi, messages: Msg[], o: { signal?: AbortSignal; quick?: boolean } = {}): Promise<string> {
  if (ai === "claude" || ai === "claude-custom") return askClaude(messages, ai === "claude-custom", o.signal);
  if (ai === "chatgpt") return askCodex(messages, o.signal);
  const { url, key } = await endpoint(ai);
  const body = {
    model: await modelName(ai),
    messages,
    ...(ai === "qwen" && { reasoning_effort: o.quick ? "off" : "low", temperature: 0.4 }),
  };
  return askServer(url, key, body, o.signal);
}

/** The JSON object in an answer, past any thinking and code fences. */
export function jsonIn(text: string): unknown {
  const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
  const [a, b] = [body.indexOf("{"), body.lastIndexOf("}")];
  if (a < 0 || b < a) throw new Error("The answer had no JSON in it.");
  return JSON.parse(body.slice(a, b + 1));
}
