import { EFFORTS, type AiModel, type Effort } from "@/api/studioTypes";
import { SERVICES } from "@/api/services";
import { dataUrl, systemOf, type Msg } from "./messages";
import type { Asking } from "./sessions";

/** Claude with the person's own Anthropic key. Anthropic answers in a shape of its own, which has things the OpenAI-style one leaves out. */

const headers = (key: string) => ({ "x-api-key": key, "anthropic-version": "2026-10-21", "content-type": "application/json" });

interface Listed {
  id: string;
  display_name?: string;
  capabilities?: { effort?: Partial<Record<Effort, { supported?: boolean }>> } | null;
}

/** The models this key may use, newest first, and how hard each can be asked to think. */
export async function anthropicModels(key: string): Promise<AiModel[]> {
  const answer = await fetch(`${SERVICES.anthropic.url}/models?limit=100`, { headers: headers(key), signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (!answer.ok) throw new Error(`${answer.status}`);
  const { data } = (await answer.json()) as { data?: Listed[] };
  return (data ?? []).map((m) => ({ id: m.id, name: m.display_name ?? m.id, efforts: EFFORTS.filter((e) => m.capabilities?.effort?.[e]?.supported) }));
}

const blocks = (content: Msg["content"]) =>
  typeof content === "string"
    ? content
    : content.flatMap((p): object[] => {
        if (p.type === "text") return p.text ? [{ type: "text", text: p.text }] : [];
        const picture = dataUrl(p.image_url.url);
        return picture ? [{ type: "image", source: { type: "base64", media_type: picture.type, data: picture.data } }] : [];
      });

const complaint = (status: number, said: string, retry: string | null) => {
  let message = said.slice(0, 300);
  try {
    message = (JSON.parse(said) as { error?: { message?: string } }).error?.message ?? message;
  } catch {
    // It answered with something other than its usual error.
  }
  return `Anthropic answered ${status}: ${message}${retry ? ` Try again in ${retry} s.` : ""}`;
};

interface Event {
  type: string;
  delta?: { type?: string; text?: string; thinking?: string; stop_reason?: string };
  error?: { type?: string; message?: string };
}

/** One answer, streamed, so that a long one never runs into a time limit. */
export async function askAnthropic(key: string, model: string, effort: Effort | "", messages: Msg[], signal?: AbortSignal, asking?: Asking): Promise<string> {
  const system = systemOf(messages);
  const body = {
    model,
    max_tokens: 64_000,
    stream: true,
    // The guides at the start are the same for every shot of a film, so they are read once and kept for a while.
    ...(system && { system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] }),
    cache_control: { type: "ephemeral" },
    ...(effort && { output_config: { effort } }),
    messages: messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: blocks(m.content) })),
  };
  const answer = await fetch(`${SERVICES.anthropic.url}/messages`, { method: "POST", headers: headers(key), body: JSON.stringify(body), signal });
  if (!answer.ok || !answer.body) throw new Error(complaint(answer.status, await answer.text(), answer.headers.get("retry-after")));

  let text = "";
  let stopped = "";
  let rest = "";
  const take = (line: string) => {
    if (!line.startsWith("data:")) return;
    const event = JSON.parse(line.slice(5)) as Event;
    if (event.type === "error") throw new Error(`Anthropic stopped: ${event.error?.type === "overloaded_error" ? "it is overloaded" : (event.error?.message ?? "it reported an error")}`);
    if (event.delta?.stop_reason) stopped = event.delta.stop_reason;
    if (asking) asking.thought += event.delta?.thinking?.length ?? 0;
    const piece = event.delta?.type === "text_delta" ? (event.delta.text ?? "") : "";
    text += piece;
    if (asking) asking.wrote += piece.length;
  };
  const decoder = new TextDecoder();
  for await (const chunk of answer.body as unknown as AsyncIterable<Uint8Array>) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    lines.forEach(take);
  }
  if (rest) take(rest);
  if (stopped === "refusal") throw new Error("Claude declined to answer this. Say it in other words, or pick another model.");
  if (stopped === "max_tokens") throw new Error("Claude's answer was longer than one answer can be. Pick less reasoning, or another model.");
  return text;
}
