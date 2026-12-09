import test from "node:test";
import assert from "node:assert/strict";
import { sendAccountEmail, mailReady } from "../worker/mail.js";
test("Resend delivery uses canonical fragment links and never returns provider secrets", async (t) => {
  let captured;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    captured = { url, options };
    return new Response('{"id":"test-message"}', { status: 200 });
  });
  const env = {
    RESEND_API_KEY: "test-private-key",
    AUTH_EMAIL_FROM: "POLYGRAPHIC <accounts@polygraphic.app>",
  };
  assert.equal(mailReady(env), true);
  assert.equal(mailReady({}), false);
  await sendAccountEmail(env, {
    to: "recipient@example.test",
    kind: "reset",
    token: "a".repeat(64),
    id: "message-1",
  });
  assert.equal(captured.url, "https://api.resend.com/emails");
  const payload = JSON.parse(captured.options.body);
  assert.match(payload.text, /https:\/\/polygraphic.app\/#reset=/);
  assert.match(payload.text, /30 minutes/);
  assert.doesNotMatch(JSON.stringify(payload), /test-private-key/);
  assert.equal(
    captured.options.headers["Idempotency-Key"],
    "polygraphic/message-1",
  );
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response("private provider details", { status: 401 }),
  );
  await assert.rejects(
    sendAccountEmail(env, {
      to: "recipient@example.test",
      kind: "verify",
      token: "b".repeat(64),
      id: "message-2",
    }),
    /^Error: The email provider could not accept this message\.$/,
  );
});
