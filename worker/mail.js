// Runtime credentials are configured in hosting secrets, never in the browser bundle.
export function mailReady(env) {
  return Boolean(env.RESEND_API_KEY && env.AUTH_EMAIL_FROM);
}
export async function sendAccountEmail(env, { to, kind, token, id }) {
  if (!mailReady(env)) throw new Error("Email delivery is not configured.");
  const origin = "https://polygraphic.app";
  // Fragments keep the bearer token out of HTTP request URLs and referrers.
  const link = `${origin}/#${kind}=${token}`;
  const verify = kind === "verify";
  const subject = verify
    ? "Verify your POLYGRAPHIC email"
    : "Reset your POLYGRAPHIC password";
  const action = verify ? "Verify email address" : "Choose a new password";
  const expiry = verify ? "24 hours" : "30 minutes";
  const text = `${subject}\n\n${action}: ${link}\n\nThis link expires in ${expiry} and can be used once. If you did not request this, ignore this email.\n\nPOLYGRAPHIC by emgrafica\nstudio@emgrafica.com`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `polygraphic/${id}`,
    },
    body: JSON.stringify({
      from: env.AUTH_EMAIL_FROM,
      to: [to],
      reply_to: "studio@emgrafica.com",
      subject,
      text,
      html: `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:40px auto;color:#151515"><h1 style="font-size:26px">POLYGRAPHIC</h1><h2>${subject}</h2><p><a href="${link}" style="display:inline-block;background:#ffa408;color:#151515;padding:16px 24px;border-radius:12px;text-decoration:none;font-weight:bold">${action}</a></p><p>This link expires in ${expiry} and can be used once.</p><p>If you did not request this, ignore this email.</p><p>POLYGRAPHIC by emgrafica<br>studio@emgrafica.com</p></div>`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    throw new Error("The email provider could not accept this message.");
}
