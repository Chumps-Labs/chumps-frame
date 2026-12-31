import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

/** The AI tools people already have signed in on their computer, run as plain text-in, text-out programs. */

const WINDOWS = process.platform === "win32";

function onPath(file: string): string | null {
  for (const dir of (process.env.PATH ?? "").split(delimiter).filter(Boolean)) {
    const full = join(dir, file);
    if (existsSync(full)) return full;
  }
  return null;
}

export function claudeBin(): string | null {
  if (process.env.CHUMPS_CLAUDE_BIN) return process.env.CHUMPS_CLAUDE_BIN;
  if (!WINDOWS) return onPath("claude");
  const exe = onPath("claude.exe");
  if (exe) return exe;
  // npm installs a claude.cmd shim; the program itself sits beside it.
  const shim = onPath("claude.cmd");
  const bundled = shim && join(shim, "..", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
  if (bundled && existsSync(bundled)) return bundled;
  const local = join(homedir(), ".local", "bin", "claude.exe");
  return existsSync(local) ? local : null;
}

export function codexBin(): string | null {
  if (process.env.CHUMPS_CODEX_BIN) return process.env.CHUMPS_CODEX_BIN;
  if (!WINDOWS) return onPath("codex");
  const exe = onPath("codex.exe");
  if (exe) return exe;
  const app = join(process.env.LOCALAPPDATA ?? "", "Programs", "OpenAI", "Codex", "bin", "codex.exe");
  return existsSync(app) ? app : null;
}

/** Google Antigravity's command line. */
export function agyBin(): string | null {
  if (process.env.CHUMPS_AGY_BIN) return process.env.CHUMPS_AGY_BIN;
  if (!WINDOWS) return onPath("agy");
  const exe = onPath("agy.exe");
  if (exe) return exe;
  const local = join(process.env.LOCALAPPDATA ?? "", "agy", "bin", "agy.exe");
  return existsSync(local) ? local : null;
}

/** OpenCode. npm puts a script on the path; the program itself sits in the package beside it. */
export function opencodeBin(): string | null {
  if (process.env.CHUMPS_OPENCODE_BIN) return process.env.CHUMPS_OPENCODE_BIN;
  if (!WINDOWS) return onPath("opencode");
  const exe = onPath("opencode.exe");
  if (exe) return exe;
  const shim = onPath("opencode.cmd");
  const bundled = shim && join(shim, "..", "node_modules", "opencode-ai", "bin", "opencode.exe");
  if (bundled && existsSync(bundled)) return bundled;
  const local = join(homedir(), ".opencode", "bin", "opencode.exe");
  return existsSync(local) ? local : null;
}

/**
 * The environment each tool runs in. Session variables of any parent agent are
 * dropped. For a subscription, API keys and custom endpoints are dropped too,
 * so the person's own plan is used and nothing is billed per call.
 */
export function envFor(tool: "claude" | "claude-custom" | "codex" | "antigravity" | "opencode"): NodeJS.ProcessEnv {
  const drop = {
    claude: /^(?:ANTHROPIC_|OPENROUTER_|CLAUDECODE$|CLAUDE_(?:CODE|AGENT|PREVIEW|PID))/i,
    "claude-custom": /^(?:CLAUDECODE$|CLAUDE_(?:CODE|AGENT|PREVIEW|PID))/i,
    codex: /^(?:OPENAI_|CODEX_API_KEY$)/i,
    antigravity: /^(?:GEMINI_|GOOGLE_|ANTIGRAVITY_)/i,
    // Its services are the ones signed in to there, keys in the environment included.
    opencode: /^(?:OPENCODE|CLAUDECODE$|CLAUDE_(?:CODE|AGENT|PREVIEW|PID))/i,
  }[tool];
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !drop.test(name))) as NodeJS.ProcessEnv;
}

export interface Ran {
  code: number;
  stdout: string;
  stderr: string;
}

export function run(
  exe: string,
  args: string[],
  o: {
    input?: string;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    signal?: AbortSignal;
    timeoutMs?: number;
    /** Reads what it complains about; answering true ends it. */
    giveUp?: (log: string) => boolean;
  } = {},
): Promise<Ran> {
  return new Promise((done, fail) => {
    if (o.signal?.aborted) return fail(new DOMException("Stopped", "AbortError"));
    const child = spawn(exe, args, { cwd: o.cwd, env: o.env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => (stdout += d));
    // On Windows a tool can start helpers of its own, so the whole tree is ended.
    const kill = () => {
      if (WINDOWS && child.pid) spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true }).on("error", () => child.kill());
      else child.kill("SIGKILL");
    };
    child.stderr.setEncoding("utf8").on("data", (d: string) => {
      stderr = (stderr + d).slice(-20_000);
      if (o.giveUp?.(stderr)) kill();
    });
    const timer = setTimeout(kill, o.timeoutMs ?? 15 * 60_000);
    const stop = () => kill();
    o.signal?.addEventListener("abort", stop);
    const settle = () => {
      clearTimeout(timer);
      o.signal?.removeEventListener("abort", stop);
    };
    child.on("error", (error) => {
      settle();
      fail(error);
    });
    child.on("close", (code) => {
      settle();
      if (o.signal?.aborted) fail(new DOMException("Stopped", "AbortError"));
      else done({ code: code ?? 1, stdout, stderr });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(o.input ?? "");
  });
}
