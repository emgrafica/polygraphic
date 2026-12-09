import { scryptAsync } from "@noble/hashes/scrypt.js";
import { accountIdentity } from "./identity.js";
const cookieName = "polygraphic_session";
const lifetime = 7 * 86400;
const hex = (bytes) =>
  Array.from(bytes, (v) => v.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (value) =>
  hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
const cookie = (request, token, age = lifetime) =>
  `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
const tokenFrom = (request) =>
  (request.headers.get("Cookie") || "")
    .split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
function error(status, message) {
  throw Object.assign(new Error(message), { status });
}
let activeHashes = 0;
async function derive(password, salt) {
  if (activeHashes >= 2) error(429, "Please try signing in again in a moment.");
  activeHashes++;
  try {
    return hex(
      await scryptAsync(password, salt, {
        N: 16384,
        r: 8,
        p: 5,
        dkLen: 32,
        maxmem: 32 * 1024 * 1024,
      }),
    );
  } finally {
    activeHashes--;
  }
}
export async function emailIdentity(request, env) {
  const token = tokenFrom(request);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(
    "SELECT a.account_id AS id,a.email FROM email_sessions s JOIN email_accounts a ON a.account_id=s.account_id WHERE s.token_hash=? AND s.expires>?",
  )
    .bind(await digest(token), Date.now())
    .first();
  return row ? { ...row, name: row.email, provider: "email" } : null;
}
export async function emailAuth(request, env, input) {
  const action = new URL(request.url).pathname.split("/").pop();
  if (action === "logout") {
    const token = tokenFrom(request);
    if (token)
      await env.DB.prepare("DELETE FROM email_sessions WHERE token_hash=?")
        .bind(await digest(token))
        .run();
    return {
      headers: { "Set-Cookie": cookie(request, "", 0) },
      data: { ok: true },
    };
  }
  if (!["signup", "login"].includes(action))
    error(404, "Account action not found.");
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = input.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    error(400, "Enter a valid email address.");
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  )
    error(400, "Use a password of 12 to 128 characters.");
  const now = Date.now(),
    window = Math.floor(now / 3600000);
  for (const [kind, value, limit] of [
    ["email", email, 15],
    ["ip", request.headers.get("CF-Connecting-IP") || "local", 60],
  ]) {
    const key = await digest(`${kind}:${value}:${window}`);
    await env.DB.prepare(
      "INSERT INTO email_auth_limits(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1",
    )
      .bind(key, now + 7200000)
      .run();
    const rate = await env.DB.prepare(
      "SELECT attempts FROM email_auth_limits WHERE key=?",
    )
      .bind(key)
      .first();
    if (rate.attempts > limit)
      error(429, "Too many sign-in attempts. Please try again in an hour.");
  }
  let row = await env.DB.prepare("SELECT * FROM email_accounts WHERE email=?")
    .bind(email)
    .first();
  if (action === "signup") {
    if (row) error(409, "An account already uses this email. Please sign in.");
    // Linking is explicit and requires an already authenticated platform account.
    const existing = input.link === true ? accountIdentity(request) : null;
    if (input.link === true && !existing)
      error(
        401,
        "Sign in to your existing account before adding email access.",
      );
    const id = existing?.id || `email:${crypto.randomUUID()}`,
      salt = random();
    const passwordHash = await derive(password, salt);
    try {
      await env.DB.prepare(
        "INSERT INTO email_accounts(account_id,email,salt,password_hash,created) VALUES(?,?,?,?,?)",
      )
        .bind(id, email, salt, passwordHash, now)
        .run();
    } catch (e) {
      if (/unique|constraint/i.test(e.message))
        error(409, "This account already has email sign-in. Please sign in.");
      throw e;
    }
    row = { account_id: id, email };
  } else {
    const computed = await derive(
      password,
      row?.salt || "polygraphic-dummy-salt-for-missing-account",
    );
    const expected = row?.password_hash || "0".repeat(64);
    let mismatch = computed.length ^ expected.length;
    for (let i = 0; i < computed.length; i++)
      mismatch |= computed.charCodeAt(i) ^ expected.charCodeAt(i);
    if (!row || mismatch) error(401, "Email or password is incorrect.");
  }
  const token = random();
  await env.DB.prepare(
    "INSERT INTO email_sessions(token_hash,account_id,expires) VALUES(?,?,?)",
  )
    .bind(await digest(token), row.account_id, now + lifetime * 1000)
    .run();
  await env.DB.prepare("DELETE FROM email_sessions WHERE expires<?")
    .bind(now)
    .run();
  await env.DB.prepare("DELETE FROM email_auth_limits WHERE expires<?")
    .bind(now)
    .run();
  return {
    headers: { "Set-Cookie": cookie(request, token) },
    data: { ok: true },
  };
}
