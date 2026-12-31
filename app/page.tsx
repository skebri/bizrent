import { redirect } from "next/navigation";
import { requireEmployee } from "@/auth";
import AppHeader from "@/components/AppHeader";
import Chat from "@/components/Chat";

export default async function Home() {
  const session = await requireEmployee();
  if (!session) redirect("/login");

  return (
    <div className="print-flow flex h-full flex-col">
      <AppHeader active="offers" userName={session.user?.name ?? session.user?.email ?? ""} />
      <Chat />
    </div>
  );
}
