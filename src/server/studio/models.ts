import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { EFFORTS, type AiModel, type Effort } from "@/api/studioTypes";
import { anthropicModels } from "./anthropic";
import { agyBin, envFor, run } from "./cli";
import { opencodeModels } from "./opencode";
import { SERVICES } from "@/api/services";

/** The models each AI offers this person, asked from the tool or service itself, so a new model appears without a new version of this app. */

const isEffort = (value: string): value is Effort => (EFFORTS as readonly string[]).includes(value);

const kept = new Map<string, { at: number; models: AiModel[] }>();
/** Lists change rarely and can take seconds to fetch. */
async function every(minutes: number, key: string, ask: () => Promise<AiModel[]>): Promise<AiModel[]> {
  const was = kept.get(key);
  if (was && Date.now() - was.at < minutes * 60_000) return was.models;
  try {
    const models = await ask();
    if (models.length) kept.set(key, { at: Date.now(), models });
    return models.length ? models : (was?.models ?? []);
  } catch {
    return was?.models ?? [];
  }
}

/** The next question asks the tool or service again. */
export const forgetModels = (key: string) => void kept.delete(key);

/** Codex keeps the list of what the signed-in plan may use. */
export const chatgptModels = () =>
  every(5, "chatgpt", async () => {
    const file = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "models_cache.json");
    const data = JSON.parse(await readFile(file, "utf8")) as {
      models?: { slug: string; display_name?: string; description?: string; visibility?: string; priority?: number; supported_reasoning_levels?: { effort: string }[] }[];
    };
    return (data.models ?? [])
      .filter((m) => m.visibility === "list")
      .sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99))
      .map((m) => ({ id: m.slug, name: m.display_name ?? m.slug, note: m.description, efforts: (m.supported_reasoning_levels ?? []).map((l) => l.effort).filter(isEffort) }));
  });

/** Claude Code takes these names for the newest model of each kind. */
export const CLAUDE_MODELS: AiModel[] = [
  { id: "sonnet", name: "Sonnet, newest", note: "Quick and capable. A good first choice.", efforts: [...EFFORTS] },
  { id: "opus", name: "Opus, newest", note: "Slower and stronger. Uses more of your plan.", efforts: [...EFFORTS] },
  { id: "fable", name: "Fable, newest", note: "The strongest, where your plan has it.", efforts: [...EFFORTS] },
  { id: "haiku", name: "Haiku, newest", note: "The fastest, for quick tries.", efforts: [] },
];

/** `agy models` lists a model once for each effort: "gemini-4-neon-high	Gemini Neon (High)". */
export const antigravityModels = () =>
  every(30, "antigravity", async () => {
    const bin = agyBin();
    if (!bin) return [];
    const { stdout } = await run(bin, ["models"], { env: envFor("antigravity"), timeoutMs: 30_000 });
    const found = new Map<string, AiModel>();
    for (const line of stdout.split("\n")) {
      const m = line.trim().match(/^([a-z0-9][\w.-]*)\t+(.+)$/i);
      if (!m || /orchestrator/i.test(m[2])) continue;
      const effort = m[1].match(/-(low|medium|high|xhigh|max)$/)?.[1];
      const id = effort ? m[1].slice(0, -effort.length - 1) : m[1];
      const model = found.get(id) ?? { id, name: m[2].replace(/\s*\([^)]*\)\s*$/, ""), efforts: [] };
      if (effort && isEffort(effort)) model.efforts = [...model.efforts, effort].sort((a, b) => EFFORTS.indexOf(a) - EFFORTS.indexOf(b));
      found.set(id, model);
    }
    return [...found.values()];
  });

export const openCodeModels = () => every(30, "opencode", opencodeModels);

interface Listed {
  id?: string;
  name?: string;
  created?: number;
  /** OpenRouter says what goes in and comes out, and which settings are taken. */
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
  supported_parameters?: string[];
}

/** Every OpenAI-style service lists its models at the same place. Anthropic has a list of its own. */
export const apiModels = (url: string, key: string | undefined) =>
  every(30, `api ${url} ${key?.slice(-6) ?? ""}`, async () => {
    if (url === SERVICES.anthropic.url) return key ? anthropicModels(key) : [];
    const answer = await fetch(`${url}/models`, { headers: key ? { authorization: `Bearer ${key}` } : {}, signal: AbortSignal.timeout(12_000), cache: "no-store" });
    if (!answer.ok) throw new Error(`${answer.status}`);
    const { data = [] } = (await answer.json()) as { data?: Listed[] };
    const many = url === SERVICES.openrouter.url;
    return data
      .filter((m) => m.id && !/embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe|rerank|sora|veo|imagen/i.test(m.id) && (m.architecture?.output_modalities ?? ["text"]).includes("text"))
      .sort((a, b) => (many ? (a.name ?? a.id!).localeCompare(b.name ?? b.id!) : (b.created ?? 0) - (a.created ?? 0) || a.id!.localeCompare(b.id!)))
      .map((m): AiModel => {
        const id = m.id!.replace(/^models\//, "");
        const thinks = !m.supported_parameters || m.supported_parameters.some((p) => p.startsWith("reasoning"));
        const blind = m.architecture?.input_modalities && !m.architecture.input_modalities.includes("image");
        return { id, name: m.name ?? id, efforts: thinks ? ["low", "medium", "high"] : [], ...(blind && { note: "It cannot see pictures, so it cannot look at its own frames." }) };
      });
  });

/** What is wrong with a key, asked of the service itself; "" when it is accepted. */
export async function keyProblem(url: string, key: string): Promise<string> {
  const { openrouter, anthropic } = SERVICES;
  // OpenRouter shows its models to everyone, so there the key itself is asked about.
  const at = url === openrouter.url ? `${url}/key` : `${url}/models`;
  const headers: Record<string, string> = url === anthropic.url ? { "x-api-key": key, "anthropic-version": "2026-10-21" } : key ? { authorization: `Bearer ${key}` } : {};
  try {
    const answer = await fetch(at, { headers, signal: AbortSignal.timeout(12_000), cache: "no-store" });
    if ([400, 401, 403].includes(answer.status)) return "The service did not accept that key. Check that all of it was pasted.";
    return "";
  } catch {
    return "The service did not answer at that address.";
  }
}
