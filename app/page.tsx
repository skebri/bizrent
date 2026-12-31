import { redirect } from "next/navigation";
import { requireEmployee } from "@/auth";
import AppHeader from "@/components/AppHeader";
import Chat, { type ChatLead } from "@/components/Chat";
import { isUuid } from "@/lib/sales/http";
import { getLead } from "@/lib/sales/store";
import { leadName } from "@/lib/sales/types";

export default async function Home({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const session = await requireEmployee();
  if (!session) redirect("/login");

  // Opened from a lead in the sales panel: the offer is made for that lead.
  const { lead: leadId } = await searchParams;
  let lead: ChatLead | null = null;
  if (isUuid(leadId)) {
    const row = await getLead(leadId).catch(() => null);
    if (row) lead = { id: row.id, name: leadName(row), company: row.companyName, lastReply: row.lastReplyText };
  }

  return (
    <div className="print-flow flex h-full flex-col">
      <AppHeader active="offers" userName={session.user?.name ?? session.user?.email ?? ""} />
      <Chat lead={lead} />
    </div>
  );
}
