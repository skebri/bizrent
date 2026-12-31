import Anthropic from "@anthropic-ai/sdk";
import mammoth from "mammoth";
import { requireEmployee } from "@/auth";
import { runTool, systemPrompt, TOOLS } from "@/lib/tools";
import type { CarListing, ChatEvent } from "@/lib/types";

export const maxDuration = 300;

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-6";
const MAX_TOOL_ROUNDS = 8;

type Msg = Anthropic.Beta.Messages.BetaMessageParam;

/**
 * The browser sends Word files as { type: "docx_upload", name, data } blocks, because the model reads
 * PDFs and images natively but not .docx. They are turned into plain text here, once; the converted
 * conversation goes back to the browser in the "done" event.
 */
async function convertUploads(messages: Msg[]): Promise<void> {
  for (const message of messages) {
    if (message.role !== "user" || !Array.isArray(message.content)) continue;
    const blocks = message.content as unknown as Record<string, unknown>[];
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (block?.type !== "docx_upload") continue;
      const name = typeof block.name === "string" ? block.name.slice(0, 120) : "dokument.docx";
      let text: string;
      try {
        const result = await mammoth.extractRawText({ buffer: Buffer.from(String(block.data ?? ""), "base64") });
        text = result.value.trim().slice(0, 60_000) || "(dokument nema teksta)";
      } catch {
        text = "(dokument nije mogao da se pročita)";
      }
      blocks[i] = { type: "text", text: `Sadržaj priloženog Word dokumenta "${name}":\n\n${text}` };
    }
  }
}

export async function POST(req: Request) {
  const session = await requireEmployee();
  if (!session) return new Response("Unauthorized", { status: 401 });

  let messages: Msg[];
  const listings = new Map<string, CarListing>();
  try {
    const body = await req.json();
    if (!Array.isArray(body?.messages) || body.messages.length === 0) throw new Error("no messages");
    messages = body.messages as Msg[];
    await convertUploads(messages);
    // The browser keeps the listings it has been shown and sends them back, because the server holds no state.
    if (Array.isArray(body.listings)) {
      for (const car of (body.listings as CarListing[]).slice(0, 200)) {
        if (car && typeof car.id === "string") listings.set(car.id, car);
      }
    }
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const employee = session.user?.name ?? session.user?.email ?? "BizRent";
  const client = new Anthropic();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          const turn = client.beta.messages.stream(
            {
              model: MODEL,
              max_tokens: 16000,
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
              thinking: { type: "adaptive" },
              output_config: { effort: "medium" },
              cache_control: { type: "ephemeral" },
              system: systemPrompt(employee),
              tools: TOOLS,
              messages,
            },
            { signal: req.signal },
          );
          turn.on("text", (delta) => emit({ type: "text", delta }));
          turn.on("streamEvent", (event) => {
            if (event.type === "content_block_start" && event.content_block.type === "server_tool_use" && event.content_block.name === "web_search") {
              emit({ type: "status", text: "Pretražujem internet…" });
            }
          });
          const response = await turn.finalMessage();
          messages.push({ role: "assistant", content: response.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });

          if (response.stop_reason === "pause_turn") continue;
          if (response.stop_reason !== "tool_use") {
            if (response.stop_reason === "refusal") {
              emit({ type: "error", message: "Asistent nije mogao da odgovori na ovaj zahtev." });
            } else if (response.stop_reason === "max_tokens") {
              emit({ type: "error", message: "Odgovor je prekinut jer je predugačak. Pokušajte ponovo." });
            }
            break;
          }

          const calls = response.content.filter(
            (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use",
          );
          const results = await Promise.all(
            calls.map(async (call): Promise<Anthropic.Beta.Messages.BetaToolResultBlockParam> => {
              try {
                const content = await runTool(call.name, call.input, { preparedBy: employee, emit, listings });
                return { type: "tool_result", tool_use_id: call.id, content };
              } catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                return { type: "tool_result", tool_use_id: call.id, content: message, is_error: true };
              }
            }),
          );
          messages.push({ role: "user", content: results });
          emit({ type: "text", delta: "\n\n" });
        }
        emit({ type: "done", messages });
      } catch (err) {
        if (!req.signal.aborted) {
          console.error("chat error", err);
          let message = "Došlo je do greške. Pokušajte ponovo.";
          if (err instanceof Anthropic.AuthenticationError) message = "ANTHROPIC_API_KEY nije ispravan ili nije podešen.";
          else if (err instanceof Anthropic.RateLimitError) message = "Previše zahteva. Sačekajte trenutak pa pokušajte ponovo.";
          else if (err instanceof Anthropic.APIError) message = `Greška AI servisa (${err.status ?? "mreža"}).`;
          emit({ type: "error", message });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
