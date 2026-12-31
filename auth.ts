import { timingSafeEqual } from "node:crypto";
import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Credentials from "next-auth/providers/credentials";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";

/** Comma-separated list of email domains that may sign in, e.g. "bizrent.rs". */
export function allowedDomains(): string[] {
  return (process.env.ALLOWED_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const domain = email.toLowerCase().split("@").pop() ?? "";
  // No configured domain means nobody gets in: fail closed.
  return allowedDomains().includes(domain);
}

export const microsoftEnabled = Boolean(
  process.env.AUTH_MICROSOFT_ENTRA_ID_ID && process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
);
/** Temporary shared-passphrase sign-in, used until Microsoft sign-in is configured. */
export const passphraseEnabled = Boolean(process.env.APP_PASSPHRASE);

function passphraseMatches(given: unknown): boolean {
  const expected = process.env.APP_PASSPHRASE;
  if (!expected || typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const providers: Provider[] = [];
if (microsoftEnabled) {
  providers.push(
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      // Single-tenant issuer: only accounts from the BizRent Microsoft 365 tenant.
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
    }),
  );
}
if (passphraseEnabled) {
  providers.push(
    Credentials({
      id: "passphrase",
      credentials: { passphrase: { type: "password" } },
      async authorize(credentials) {
        if (!passphraseMatches(credentials?.passphrase)) {
          // Slow down guessing a little.
          await new Promise((resolve) => setTimeout(resolve, 1000));
          return null;
        }
        // Everyone shares one identity in this mode.
        return { id: "passphrase", name: "BizRent tim", email: `tim@${allowedDomains()[0] ?? "bizrent.local"}` };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers,
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ profile, user, account }) {
      if (account?.provider === "passphrase") return passphraseEnabled;
      const email =
        (profile?.email as string | undefined) ??
        (profile?.preferred_username as string | undefined) ??
        user?.email;
      return isAllowedEmail(email);
    },
    jwt({ token, profile, account }) {
      if (account) token.viaPassphrase = account.provider === "passphrase";
      if (profile) {
        token.email =
          (profile.email as string | undefined) ??
          (profile.preferred_username as string | undefined) ??
          token.email;
      }
      return token;
    },
    session({ session, token }) {
      (session as { viaPassphrase?: boolean }).viaPassphrase = token.viaPassphrase === true;
      return session;
    },
  },
});

/** Session of a signed-in BizRent employee, or null. Re-checks the domain on every request. */
export async function requireEmployee() {
  const session = await auth();
  if (!session?.user) return null;
  // A passphrase session stops working the moment the passphrase is removed from the environment.
  if ((session as { viaPassphrase?: boolean }).viaPassphrase) return passphraseEnabled ? session : null;
  if (!isAllowedEmail(session.user.email)) return null;
  return session;
}
