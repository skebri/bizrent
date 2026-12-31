import { isUuid, salesApi } from "@/lib/sales/http";
import { LemlistError } from "@/lib/sales/lemlist";
import { loadConversation, NoConversationError } from "@/lib/sales/messages";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/** The conversation with the lead, read live from lemlist. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    try {
      const { messages } = await loadConversation(id);
      return { messages, note: null };
    } catch (err) {
      if (err instanceof NoConversationError || err instanceof LemlistError) return { messages: [], note: err.message };
      throw err;
    }
  });
}
