import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/auth";
import AppHeader from "@/components/AppHeader";
import OfferEditor from "@/components/sales/OfferEditor";

export const metadata: Metadata = { title: "BizRent ponuda: izmena" };

export default async function OfferEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireEmployee();
  if (!session) redirect("/login");
  const { id } = await params;
  return (
    <div className="flex h-full flex-col">
      <AppHeader active="sales" userName={session.user?.name ?? session.user?.email ?? ""} />
      <OfferEditor offerId={id} />
    </div>
  );
}
