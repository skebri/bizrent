import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { allowedDomains, microsoftEnabled, passphraseEnabled, requireEmployee, signIn } from "@/auth";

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
        {error && (
          <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error === "CredentialsSignin"
              ? "Pogrešna lozinka."
              : error === "AccessDenied"
                ? "Pristup je dozvoljen samo BizRent email adresama."
                : "Prijava nije uspela. Pokušajte ponovo."}
          </div>
        )}

        {passphraseEnabled && (
          <form
            className="mt-6"
            action={async (formData: FormData) => {
              "use server";
              try {
                await signIn("passphrase", { passphrase: formData.get("passphrase"), redirectTo: "/" });
              } catch (err) {
                if (err instanceof AuthError) redirect("/login?error=CredentialsSignin");
                throw err;
              }
            }}
          >
            <label className="block text-sm font-medium text-slate-800" htmlFor="passphrase">
              Lozinka
            </label>
            <input
              id="passphrase"
              name="passphrase"
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 outline-none ring-blue-600 focus:ring-2"
            />
            <button
              type="submit"
              className="mt-3 w-full rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white transition hover:bg-slate-700"
            >
              Prijava
            </button>
          </form>
        )}

        {microsoftEnabled && (
          <form
            className="mt-6"
            action={async () => {
              "use server";
              await signIn("microsoft-entra-id", { redirectTo: "/" });
            }}
          >
            <p className="mb-2 text-sm text-slate-600">
              Službeni Microsoft nalog{domains.length > 0 ? ` (@${domains.join(", @")})` : ""}
            </p>
            <button
              type="submit"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-900 transition hover:bg-slate-50"
            >
              Prijava preko Microsoft naloga
            </button>
          </form>
        )}

        {!passphraseEnabled && !microsoftEnabled && (
          <p className="mt-4 text-sm text-slate-600">Prijava još nije podešena.</p>
        )}
      </div>
    </main>
  );
}
