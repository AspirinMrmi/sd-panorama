import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authorizeCredentials } from "@/features/auth/authorize-credentials";

export const { handlers, auth, signIn, signOut } = NextAuth({
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        login: { label: "账号", type: "text" },
        password: { label: "密码", type: "password" },
      },
      authorize: authorizeCredentials,
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
        token.sessionVersion = user.sessionVersion;
      }

      const legacyToken = token as typeof token & {
        role?: unknown;
        teamId?: unknown;
      };
      delete legacyToken.role;
      delete legacyToken.teamId;

      return token;
    },
    session({ session, token }) {
      const safeUser = { ...session.user } as typeof session.user & {
        role?: unknown;
        teamId?: unknown;
      };
      delete safeUser.role;
      delete safeUser.teamId;
      session.user = { ...safeUser, id: token.id };
      return session;
    },
  },
});
