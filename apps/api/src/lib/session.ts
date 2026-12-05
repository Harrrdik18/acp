import { SignJWT, jwtVerify } from "jose";

const COOKIE = "jopana_session";
const secret = () =>
  new TextEncoder().encode(process.env.SESSION_SECRET ?? "dev-only-secret-change-me-please-32chars");

export const SESSION_COOKIE = COOKIE;

export async function signSession(userId: string) {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
}

export async function readSession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
