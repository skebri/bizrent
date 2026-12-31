import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { Logo, Notice, buttonClass, fieldClass } from "@/components/ui";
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
    <main className="flex min-h-full flex-col items-center justify-center bg-navy p-6">
      <Logo onDark className="mb-8 h-7" />
      <div className="w-full max-w-sm rounded-card bg-white p-8 shadow-card">
        <h1 className="text-2xl font-medium tracking-tight text-ink">Prijava</h1>
        <p className="mt-1 text-sm text-ink-muted">Ponude i prodaja, samo za BizRent tim.</p>
        {error && (
          <div className="mt-4">
            <Notice>
            {error === "CredentialsSignin"
              ? "Pogrešna lozinka."
              : error === "AccessDenied"
                ? "Pristup je dozvoljen samo BizRent email adresama."
                : "Prijava nije uspela. Pokušajte ponovo."}
          </Notice>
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
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted" htmlFor="passphrase">
              Lozinka
            </label>
            <input
              id="passphrase"
              name="passphrase"
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              className={fieldClass}
            />
            <button
              type="submit"
              className={`${buttonClass("primary")} mt-4 w-full`}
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
            <p className="mb-2 text-sm text-ink-muted">
              Službeni Microsoft nalog{domains.length > 0 ? ` (@${domains.join(", @")})` : ""}
            </p>
            <button
              type="submit"
              className={`${buttonClass("secondary")} w-full`}
            >
              Prijava preko Microsoft naloga
            </button>
          </form>
        )}

        {!passphraseEnabled && !microsoftEnabled && (
          <p className="mt-4 text-sm text-ink-muted">Prijava još nije podešena.</p>
        )}
      </div>
    </main>
  );
}
