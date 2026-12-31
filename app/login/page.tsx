import { redirect } from "next/navigation";
import { allowedDomains, requireEmployee, signIn } from "@/auth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await requireEmployee()) redirect("/");
  const { error } = await searchParams;
  const domains = allowedDomains();

  return (
    <main className="flex min-h-full items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">BizRent</div>
        <h1 className="mt-1 text-2xl font-bold">Asistent za ponude</h1>
        <p className="mt-2 text-sm text-slate-600">
          Prijavite se službenim Microsoft nalogom
          {domains.length > 0 ? ` (@${domains.join(", @")})` : ""}.
        </p>
        {error && (
          <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error === "AccessDenied"
              ? "Pristup je dozvoljen samo BizRent email adresama."
              : "Prijava nije uspela. Pokušajte ponovo."}
          </div>
        )}
        <form
          className="mt-6"
          action={async () => {
            "use server";
            await signIn("microsoft-entra-id", { redirectTo: "/" });
          }}
        >
          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-700"
          >
            Prijava preko Microsoft naloga
          </button>
        </form>
      </div>
    </main>
  );
}
