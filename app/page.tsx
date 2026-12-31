import { redirect } from "next/navigation";
import { requireEmployee, signOut } from "@/auth";
import Chat from "@/components/Chat";

export default async function Home() {
  const session = await requireEmployee();
  if (!session) redirect("/login");

  return (
    <div className="print-flow flex h-full flex-col">
      <header className="no-print flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">BizRent</div>
          <div className="text-base font-bold leading-tight">Asistent za ponude</div>
        </div>
        <form
          className="flex items-center gap-3 text-sm"
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/login" });
          }}
        >
          <span className="hidden text-slate-300 sm:inline">{session.user?.name ?? session.user?.email}</span>
          <button className="rounded-lg border border-white/20 px-3 py-1.5 hover:bg-white/10">Odjava</button>
        </form>
      </header>
      <Chat />
    </div>
  );
}
