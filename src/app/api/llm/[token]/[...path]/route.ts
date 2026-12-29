import { complete, endpoint, modelName, type Msg } from "@/server/studio/ai";
import { localOnly } from "@/server/studio/local";
import { sessionOf, type Session } from "@/server/studio/sessions";

/**
 * The model bridge. The engine asks models in the OpenAI style; this answers it
 * with whichever AI the person chose, including their Claude or ChatGPT plan.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string; path: string[] }> };

async function open(request: Request, { params }: Context) {
  const refused = localOnly(request);
  if (refused) return { refused };
  const { token, path } = await params;
  const session = sessionOf(token);
  if (!session || session.signal.aborted) return { refused: Response.json({ error: "This run has ended." }, { status: 410 }) };
  return { session, path: path.join("/") };
}

export async function GET(request: Request, context: Context) {
  const { refused, session, path } = await open(request, context);
  if (refused) return refused;
  if (path !== "v1/models") return Response.json({ error: "Not found" }, { status: 404 });
  // The local server knows whether it can see pictures; the others are taken to.
  if (session.ai === "qwen") return forward(await fetch(`${(await endpoint("qwen")).url}/models`, { signal: session.signal }), session);
  return Response.json({ data: [{ id: await modelName(session.ai) }], models: [{ capabilities: ["multimodal"] }] });
}

interface Body {
  messages: Msg[];
  model?: string;
  temperature?: number;
  reasoning_effort?: string;
  response_format?: { type: string; schema?: unknown };
}

export async function POST(request: Request, context: Context) {
  const { refused, session, path } = await open(request, context);
  if (refused) return refused;
  if (path !== "v1/chat/completions") return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await request.json()) as Body;

  if (session.ai === "qwen" || session.ai === "api") {
    const { url, key } = await endpoint(session.ai);
    const sent: Record<string, unknown> = { ...body, model: await modelName(session.ai) };
    if (session.ai === "qwen") sent.reasoning_effort ??= "low";
    else {
      // Hosted services reject fields they do not know.
      delete sent.response_format;
      delete sent.reasoning_effort;
      delete sent.temperature;
    }
    const answer = await fetch(`${url}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) },
      body: JSON.stringify(sent),
      signal: session.signal,
    });
    return forward(answer, session);
  }

  const messages = [...body.messages];
  const schema = body.response_format?.schema;
  if (schema) messages.push({ role: "user", content: `Answer with one JSON object that validates against this JSON Schema:\n${JSON.stringify(schema)}` });
  return streamed(session, () => complete(session.ai, messages, { signal: session.signal }));
}

/** Passes a server's answer straight back, and keeps its complaint if it had one. */
async function forward(answer: Response, session: Session) {
  if (!answer.ok) {
    const text = await answer.text();
    session.failure = `The model answered ${answer.status}: ${text.slice(0, 300)}`;
    return new Response(text, { status: answer.status });
  }
  return new Response(answer.body, { headers: { "content-type": answer.headers.get("content-type") ?? "application/json" } });
}

/**
 * Command-line tools answer all at once, possibly after minutes. The connection
 * is kept alive meanwhile, so the engine does not give up on it.
 */
function streamed(session: Session, act: () => Promise<string>) {
  const encoder = new TextEncoder();
  const event = (value: unknown) => encoder.encode(`data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`);
  let ping: ReturnType<typeof setInterval>;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      ping = setInterval(() => controller.enqueue(encoder.encode(": working\n\n")), 10_000);
      try {
        const text = await act();
        session.failure = undefined;
        controller.enqueue(event({ choices: [{ delta: { content: text } }] }));
        controller.enqueue(event({ choices: [{ delta: {}, finish_reason: "stop" }] }));
        controller.enqueue(event("[DONE]"));
        controller.close();
      } catch (error) {
        session.failure = (error as Error).message;
        controller.error(error);
      } finally {
        clearInterval(ping);
      }
    },
    cancel() {
      clearInterval(ping);
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
