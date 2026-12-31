import { askService, complete, countStream, effortOf, modelName, type Msg } from "@/server/studio/ai";
import { localOnly, QWEN } from "@/server/studio/local";
import { sessionOf, startAsking, type Asking, type Session } from "@/server/studio/sessions";

/**
 * The model bridge. The engine asks models in the OpenAI style; this answers it
 * with whichever AI the person chose: the local server, a plan, or a service they gave a key for.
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
  if (session.ai === "qwen") return forward(await fetch(`${QWEN}/models`, { signal: session.signal }), session);
  return Response.json({ data: [{ id: await modelName(session.ai, session.made) }], models: [{ capabilities: ["multimodal"] }] });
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

  if (session.ai === "qwen") {
    const effort = await effortOf("qwen", session.made);
    const sent: Record<string, unknown> = { ...body, model: await modelName("qwen", session.made) };
    // A step that asked for no thinking keeps to that; otherwise the person's choice counts.
    if (effort && sent.reasoning_effort !== "off") sent.reasoning_effort = effort;
    sent.reasoning_effort ??= "low";
    const asking = startAsking(session);
    return forward(await askService(QWEN, undefined, sent, session.signal), session, asking);
  }

  // The others reject fields they do not know, so the shape of the answer is asked for in words.
  const messages = [...body.messages];
  const schema = body.response_format?.schema;
  if (schema) messages.push({ role: "user", content: `Answer with one JSON object that validates against this JSON Schema:\n${JSON.stringify(schema)}` });
  // The engine says which of its questions need no thinking, or less of it than the film as a whole.
  const need = ({ off: "least", low: "less" } as const)[body.reasoning_effort ?? ""];
  return streamed(session, () => complete(session.ai, messages, { signal: session.signal, watch: session, need }));
}

/** Passes a server's answer straight back, counting its words, and keeps its complaint if it had one. */
async function forward(answer: Response, session: Session, asking?: Asking) {
  const done = () => {
    if (session.asking === asking) session.asking = undefined;
  };
  if (!answer.ok) {
    const text = await answer.text();
    session.failure = `The model answered ${answer.status}: ${text.slice(0, 300)}`;
    done();
    return new Response(text, { status: answer.status });
  }
  let body: ReadableStream<Uint8Array> | null = answer.body;
  if (body && asking) {
    const count = countStream(asking);
    body = body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          count.push(chunk);
          controller.enqueue(chunk);
        },
        flush: done,
      }),
    );
  }
  return new Response(body, { headers: { "content-type": answer.headers.get("content-type") ?? "application/json" } });
}

/**
 * Command-line tools answer all at once, possibly after minutes. The connection
 * is kept alive meanwhile, so the engine does not give up on it.
 */
function streamed(session: Session, act: () => Promise<string>) {
  const encoder = new TextEncoder();
  const event = (value: unknown) => encoder.encode(`data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`);
  let ping: ReturnType<typeof setInterval>;
  let gone = false;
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
        // Whoever asked has stopped listening: that is no fault of the model's.
        if (gone) return;
        session.failure = (error as Error).message;
        controller.error(error);
      } finally {
        clearInterval(ping);
      }
    },
    cancel() {
      gone = true;
      clearInterval(ping);
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
