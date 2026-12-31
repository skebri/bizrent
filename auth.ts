import NextAuth from "next-auth";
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

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    MicrosoftEntraID({
      clientId: process.env.AUTH_MICROSOFT_ENTRA_ID_ID,
      clientSecret: process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET,
      // Single-tenant issuer: only accounts from the BizRent Microsoft 365 tenant.
      issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
    }),
  ],
  session: { strategy: "jwt", maxAge: 60 * 60 * 12 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ profile, user }) {
      const email =
        (profile?.email as string | undefined) ??
        (profile?.preferred_username as string | undefined) ??
        user?.email;
      return isAllowedEmail(email);
    },
    jwt({ token, profile }) {
      if (profile) {
        token.email =
          (profile.email as string | undefined) ??
          (profile.preferred_username as string | undefined) ??
          token.email;
      }
      return token;
    },
    session({ session }) {
      return session;
    },
  },
});

/** Session of a signed-in BizRent employee, or null. Re-checks the domain on every request. */
export async function requireEmployee() {
  const session = await auth();
  if (!session?.user?.email || !isAllowedEmail(session.user.email)) return null;
  return session;
}
