import { isUuid, salesApi } from "@/lib/sales/http";
import { conversationFor } from "@/lib/sales/messages";
import { getLead } from "@/lib/sales/store";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/** The conversation with the lead (lemlist and the panel's own record) and the ways to answer them. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  return salesApi(async () => {
    if (!isUuid(id)) return null;
    const lead = await getLead(id);
    if (!lead) return null;
    const { messages, note, routes } = await conversationFor(lead);
    return { messages, note, routes };
  });
}
