import { scryptAsync } from "@noble/hashes/scrypt.js";
import { accountIdentity } from "./identity.js";
import { mailReady, sendAccountEmail } from "./mail.js";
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
    "SELECT a.account_id AS id,a.email,a.verified_at FROM email_sessions s JOIN email_accounts a ON a.account_id=s.account_id WHERE s.token_hash=? AND s.expires>? AND s.credential_version=a.credential_version",
  )
    .bind(await digest(token), Date.now())
    .first();
  return row
    ? {
        id: row.id,
        email: row.email,
        emailVerified: !!row.verified_at,
        name: row.email,
        provider: "email",
      }
    : null;
}
async function rateLimit(env, request, category, email, limit = 15) {
  const now = Date.now(),
    window = Math.floor(now / 3600000);
  await env.DB.prepare("DELETE FROM email_auth_limits WHERE expires<?")
    .bind(now)
    .run();
  for (const [kind, value, max] of [
    ["email", email, limit],
    ["ip", request.headers.get("CF-Connecting-IP") || "local", 60],
  ]) {
    const key = await digest(`${category}:${kind}:${value}:${window}`);
    await env.DB.prepare(
      "INSERT INTO email_auth_limits(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=attempts+1",
    )
      .bind(key, now + 7200000)
      .run();
    const row = await env.DB.prepare(
      "SELECT attempts FROM email_auth_limits WHERE key=?",
    )
      .bind(key)
      .first();
    if (row.attempts > max)
      error(429, "Too many requests. Please try again in an hour.");
  }
}
function validPassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  )
    error(400, "Use a password of 12 to 128 characters.");
}
async function issueLink(env, row, kind, deliver) {
  const token = random(),
    tokenHash = await digest(token),
    now = Date.now();
  await env.DB.prepare("DELETE FROM account_email_tokens WHERE expires<?")
    .bind(now)
    .run();
  await env.DB.prepare(
    "INSERT INTO account_email_tokens(token_hash,account_id,kind,credential_version,verification_version,expires) VALUES(?,?,?,?,?,?)",
  )
    .bind(
      tokenHash,
      row.account_id,
      kind,
      row.credential_version || 0,
      row.verification_version || 0,
      now + (kind === "verify" ? 86400000 : 1800000),
    )
    .run();
  try {
    await deliver(env, { to: row.email, kind, token, id: tokenHash });
  } catch {
    await env.DB.prepare("DELETE FROM account_email_tokens WHERE token_hash=?")
      .bind(tokenHash)
      .run();
    throw Object.assign(
      new Error("Email could not be sent. Please try again later."),
      { status: 503 },
    );
  }
}
export async function emailAuth(
  request,
  env,
  input,
  { sendEmail = sendAccountEmail, context } = {},
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    error(400, "Enter your account details.");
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
  if (["verify", "reset"].includes(action)) {
    await rateLimit(env, request, "consume", String(input.token || ""), 60);
    if (typeof input.token !== "string" || !/^[a-f0-9]{64}$/.test(input.token))
      error(400, "This link is invalid or has expired. Request a new one.");
    const tokenHash = await digest(input.token),
      now = Date.now();
    if (action === "reset") {
      validPassword(input.password);
      if (input.password !== input.confirmPassword)
        error(400, "The passwords do not match.");
      const valid = await env.DB.prepare(
        "SELECT t.account_id FROM account_email_tokens t JOIN email_accounts a ON a.account_id=t.account_id WHERE t.token_hash=? AND t.kind='reset' AND t.expires>? AND t.credential_version=a.credential_version",
      )
        .bind(tokenHash, now)
        .first();
      if (!valid)
        error(400, "This link is invalid or has expired. Request a new one.");
      const salt = random(),
        passwordHash = await derive(input.password, salt);
      // This atomic version change consumes the token and invalidates every old session,
      // including a login that was already in flight when the password changed.
      const changed = await env.DB.prepare(
        "UPDATE email_accounts SET salt=?,password_hash=?,credential_version=credential_version+1,verification_version=verification_version+1,verified_at=COALESCE(verified_at,?) WHERE account_id=(SELECT account_id FROM account_email_tokens WHERE token_hash=? AND kind='reset' AND expires>?) AND credential_version=(SELECT credential_version FROM account_email_tokens WHERE token_hash=?) RETURNING account_id",
      )
        .bind(salt, passwordHash, now, tokenHash, now, tokenHash)
        .first();
      if (!changed)
        error(400, "This link is invalid or has expired. Request a new one.");
      await env.DB.prepare(
        "DELETE FROM email_sessions WHERE account_id=? AND credential_version<(SELECT credential_version FROM email_accounts WHERE account_id=?)",
      )
        .bind(changed.account_id, changed.account_id)
        .run();
      return {
        headers: { "Set-Cookie": cookie(request, "", 0) },
        data: { ok: true },
      };
    }
    const changed = await env.DB.prepare(
      "UPDATE email_accounts SET verified_at=COALESCE(verified_at,?),verification_version=verification_version+1 WHERE account_id=(SELECT account_id FROM account_email_tokens WHERE token_hash=? AND kind='verify' AND expires>?) AND credential_version=(SELECT credential_version FROM account_email_tokens WHERE token_hash=?) AND verification_version=(SELECT verification_version FROM account_email_tokens WHERE token_hash=?) RETURNING account_id",
    )
      .bind(now, tokenHash, now, tokenHash, tokenHash)
      .first();
    if (!changed)
      error(400, "This link is invalid or has expired. Request a new one.");
    return { data: { ok: true } };
  }
  if (action === "resend-verification") {
    const identity = await emailIdentity(request, env);
    if (!identity) error(401, "Sign in to request a verification email.");
    await rateLimit(env, request, "verification", identity.email, 5);
    if (identity.emailVerified)
      return { data: { ok: true, alreadyVerified: true } };
    if (!mailReady(env))
      error(503, "Email delivery is being connected. Please try again later.");
    const row = await env.DB.prepare(
      "SELECT * FROM email_accounts WHERE account_id=?",
    )
      .bind(identity.id)
      .first();
    await issueLink(env, row, "verify", sendEmail);
    return { data: { ok: true } };
  }
  if (!["signup", "login", "forgot-password"].includes(action))
    error(404, "Account action not found.");
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    error(400, "Enter a valid email address.");
  const password = input.password;
  await rateLimit(
    env,
    request,
    action === "forgot-password" ? "recovery" : "signin",
    email,
    action === "forgot-password" ? 5 : 15,
  );
  if (action === "forgot-password") {
    if (!mailReady(env))
      error(503, "Email delivery is being connected. Please try again later.");
    const row = await env.DB.prepare(
      "SELECT * FROM email_accounts WHERE email=?",
    )
      .bind(email)
      .first();
    // Same response for registered and unknown addresses. Delivery runs after the
    // response on Workers, so provider latency does not reveal account existence.
    const task = row
      ? issueLink(env, row, "reset", sendEmail).catch(() => {
          console.error("POLYGRAPHIC account email delivery failed.");
        })
      : Promise.resolve();
    if (context?.waitUntil) context.waitUntil(task);
    else await task;
    return {
      data: {
        ok: true,
        message:
          "If an account uses this email, a password-reset link will arrive shortly.",
      },
    };
  }
  validPassword(password);
  const now = Date.now();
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
    row = {
      account_id: id,
      email,
      credential_version: 0,
      verification_version: 0,
    };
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
    "INSERT INTO email_sessions(token_hash,account_id,expires,credential_version) VALUES(?,?,?,?)",
  )
    .bind(
      await digest(token),
      row.account_id,
      now + lifetime * 1000,
      row.credential_version || 0,
    )
    .run();
  await env.DB.prepare("DELETE FROM email_sessions WHERE expires<?")
    .bind(now)
    .run();
  await env.DB.prepare("DELETE FROM email_auth_limits WHERE expires<?")
    .bind(now)
    .run();
  let verificationSent = false;
  if (action === "signup" && mailReady(env)) {
    try {
      await issueLink(env, row, "verify", sendEmail);
      verificationSent = true;
    } catch {
      /* Account and drafts remain usable; the customer can resend. */
    }
  }
  return {
    headers: { "Set-Cookie": cookie(request, token) },
    data: { ok: true, verificationSent, emailReady: mailReady(env) },
  };
}
