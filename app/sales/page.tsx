import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireEmployee } from "@/auth";
import AppHeader from "@/components/AppHeader";
import SalesPanel from "@/components/sales/SalesPanel";

export const metadata: Metadata = { title: "BizRent prodaja" };

export default async function SalesPage() {
  const session = await requireEmployee();
  if (!session) redirect("/login");
  return (
    <div className="flex h-full flex-col">
      <AppHeader active="sales" userName={session.user?.name ?? session.user?.email ?? ""} />
      <SalesPanel />
    </div>
  );
}
