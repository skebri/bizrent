import Link from "next/link";
import { signOut } from "@/auth";

const TABS = [
  { id: "offers", href: "/", label: "Ponude" },
  { id: "sales", href: "/sales", label: "Prodaja" },
] as const;

export default function AppHeader({ active, userName }: { active: "offers" | "sales"; userName: string }) {
  return (
    <header className="no-print flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white">
      <div className="flex items-center gap-5">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">BizRent</div>
          <div className="text-base font-bold leading-tight">{active === "sales" ? "Prodaja" : "Asistent za ponude"}</div>
        </div>
        <nav className="flex gap-1 text-sm">
          {TABS.map((tab) => (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={tab.id === active ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 ${tab.id === active ? "bg-white/15 font-semibold" : "text-slate-300 hover:bg-white/10"}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
      <form
        className="flex items-center gap-3 text-sm"
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/login" });
        }}
      >
        <span className="hidden text-slate-300 sm:inline">{userName}</span>
        <button className="rounded-lg border border-white/20 px-3 py-1.5 hover:bg-white/10">Odjava</button>
      </form>
    </header>
  );
}
