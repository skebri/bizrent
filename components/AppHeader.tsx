import Link from "next/link";
import { signOut } from "@/auth";
import { Logo } from "@/components/ui";

const TABS = [
  { id: "offers", href: "/", label: "Ponude" },
  { id: "sales", href: "/sales", label: "Prodaja" },
] as const;

export default function AppHeader({ active, userName }: { active: "offers" | "sales"; userName: string }) {
  return (
    <header className="no-print flex items-center justify-between gap-2 bg-navy px-3 py-3 text-white sm:gap-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3 sm:gap-7">
        <Link href="/" aria-label="BizRent, početna" className="shrink-0">
          <Logo onDark className="h-3.5 sm:h-5" />
        </Link>
        <nav className="flex gap-1 text-sm">
          {TABS.map((tab) => (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={tab.id === active ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 font-semibold transition-colors sm:px-4 ${tab.id === active ? "bg-green text-green-ink" : "text-panel-text hover:bg-white/10"}`}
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
        <span className="hidden text-panel-text sm:inline">{userName}</span>
        <button className="rounded-full border border-white/25 px-3 py-1.5 sm:px-4 font-semibold transition-colors hover:bg-white/10">Odjava</button>
      </form>
    </header>
  );
}
