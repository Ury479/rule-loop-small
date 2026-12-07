import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

type FocusAccess = {
  sub: string;
  scope: "focus:samples:read";
  exp: number;
  nonce: string;
};
const SCOPE = "focus:samples:read";

function signature(body: string) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("Authentication configuration unavailable");
  return createHmac("sha256", secret)
    .update("ruleloop-focus-read-v1." + body)
    .digest();
}

export function issueFocusAccess(userId: string, now = Date.now()) {
  const expiresAt = new Date(now + 30 * 86_400_000);
  const payload: FocusAccess = {
    sub: userId,
    scope: SCOPE,
    exp: expiresAt.getTime(),
    nonce: randomBytes(24).toString("base64url"),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const token = body + "." + signature(body).toString("base64url");
  return {
    token,
    hash: focusTokenHash(token),
    expiresAt: expiresAt.toISOString(),
  };
}

export function focusTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyFocusAccess(
  token: string,
  now = Date.now(),
): FocusAccess | null {
  if (token.length > 1500) return null;
  try {
    const [body, supplied, extra] = token.split(".");
    if (!body || !supplied || extra) return null;
    const expected = signature(body);
    const candidate = Buffer.from(supplied, "base64url");
    if (
      expected.length !== candidate.length ||
      !timingSafeEqual(expected, candidate)
    )
      return null;
    const value: unknown = JSON.parse(
      Buffer.from(body, "base64url").toString(),
    );
    if (!value || typeof value !== "object") return null;
    const data = value as FocusAccess;
    return typeof data.sub === "string" &&
      data.sub.length > 0 &&
      data.scope === SCOPE &&
      Number.isFinite(data.exp) &&
      data.exp > now &&
      typeof data.nonce === "string"
      ? data
      : null;
  } catch {
    return null;
  }
}
