import { stories } from "../src/content.js";
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import Stripe from "stripe";
import { unzipSync, strFromU8 } from "fflate";
import { createApp } from "../server/index.js";
import { validateStory, slideMarkup } from "../server/model.js";

test("accounts, story ownership, publishing paywall, signed billing and exports", async (t) => {
  process.env.STRIPE_PRICE_ID = "price_test";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_local_test";
  const stripeSDK = new Stripe("sk_test_local_only");
  let subscription = {
    id: "sub_test",
    status: "active",
    customer: "cus_test",
    metadata: {},
    items: { data: [{ price: { id: "price_test" } }] },
  };
  const fakeStripe = {
    webhooks: stripeSDK.webhooks,
    subscriptions: { retrieve: async () => subscription },
    checkout: {
      sessions: {
        create: async () => ({ url: "https://checkout.stripe.com/test" }),
      },
    },
    billingPortal: {
      sessions: {
        create: async () => ({ url: "https://billing.stripe.com/test" }),
      },
    },
  };
  const app = await createApp({ database: ":memory:", stripe: fakeStripe });
  const server = http.createServer(app.handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    await app.close();
    delete process.env.STRIPE_PRICE_ID;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });
  async function req(
    path,
    { method = "GET", body, cookie, headers = {} } = {},
  ) {
    return fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }
  let cookieA, cookieB, userId, storyId;
  await t.test(
    "public library hides full template content; free demo works",
    async () => {
      const r = await req("/api/library");
      const d = await r.json();
      assert.equal(r.status, 200);
      assert.equal(d.stories.length, stories.length);
      assert.equal(d.stories[0].slides, undefined);
      assert.equal((await (await req("/api/demo")).json()).slides.length, 6);
      assert.equal((await req("/api/stories")).status, 401);
    },
  );
  await t.test(
    "signup hashes passwords, sets opaque HttpOnly session and rejects weak passwords",
    async () => {
      assert.equal(
        (
          await req("/api/auth/signup", {
            method: "POST",
            body: { email: "a@example.com", password: "short" },
          })
        ).status,
        400,
      );
      const r = await req("/api/auth/signup", {
        method: "POST",
        body: { email: "a@example.com", password: "long-secure-password" },
      });
      assert.equal(r.status, 200);
      cookieA = r.headers.get("set-cookie").split(";")[0];
      assert.match(r.headers.get("set-cookie"), /HttpOnly/);
      const d = await r.json();
      userId = d.user.id;
      assert.equal(d.user.plan, "free");
      assert.equal(d.user.password, undefined);
      const stored = app.db
        .prepare("SELECT password FROM users WHERE id=?")
        .get(userId);
      assert.notEqual(stored.password, "long-secure-password");
      const b = await req("/api/auth/signup", {
        method: "POST",
        body: { email: "b@example.com", password: "another-long-password" },
      });
      cookieB = b.headers.get("set-cookie").split(";")[0];
    },
  );
  await t.test("origin validation rejects cross-site writes", async () => {
    assert.equal(
      (
        await req("/api/stories", {
          method: "POST",
          cookie: cookieA,
          headers: { Origin: "https://another-site.example" },
          body: {},
        })
      ).status,
      403,
    );
  });
  await t.test(
    "drafts persist, validate input, and remain private to their owner",
    async () => {
      assert.equal(
        (
          await req("/api/stories", {
            method: "POST",
            cookie: cookieA,
            body: { title: "Missing content" },
          })
        ).status,
        400,
      );
      const library = await (await req("/api/library")).json();
      const r = await req("/api/stories", {
        method: "POST",
        cookie: cookieA,
        body: { templateId: library.stories.find((s) => !s.sampleKind).id },
      });
      assert.equal(r.status, 201);
      const s = await r.json();
      storyId = s.id;
      assert.equal(s.slides.length, 6);
      assert.equal(
        (await req(`/api/stories/${storyId}`, { cookie: cookieB })).status,
        404,
      );
      assert.equal(
        (
          await req(`/api/stories/${storyId}`, {
            method: "DELETE",
            cookie: cookieB,
          })
        ).status,
        404,
      );
      assert.equal(
        (await (await req("/api/stories", { cookie: cookieA })).json()).stories
          .length,
        1,
      );
      s.slides[0].title = '<script>alert("test")</script>';
      const updated = await req(`/api/stories/${storyId}`, {
        method: "PUT",
        cookie: cookieA,
        body: s,
      });
      assert.equal(updated.status, 200);
    },
  );
  await t.test(
    "free accounts cannot publish/download and a return URL grants nothing",
    async () => {
      assert.equal(
        (
          await req(`/api/stories/${storyId}/publish`, {
            method: "POST",
            cookie: cookieA,
          })
        ).status,
        402,
      );
      assert.equal(
        (await req(`/api/stories/${storyId}/download`, { cookie: cookieA }))
          .status,
        402,
      );
      assert.equal((await req(`/api/public/${storyId}`)).status, 404);
      const preview = await (
        await req(`/api/preview/${storyId}`, { cookie: cookieA })
      ).json();
      assert.equal(preview.previewLimited, true);
      assert.equal(preview.slides.length, 2);
      assert.equal(
        (await req(`/api/preview/${storyId}`, { cookie: cookieB })).status,
        404,
      );
      assert.equal(
        (
          await (
            await req("/api/me?checkout=success", { cookie: cookieA })
          ).json()
        ).user.plan,
        "free",
      );
    },
  );
  const webhook = async (id, status = "active", valid = true) => {
    subscription = { ...subscription, status, metadata: { userId } };
    const payload = JSON.stringify({
      id,
      type: "customer.subscription.updated",
      data: { object: { id: subscription.id } },
    });
    const signature = stripeSDK.webhooks.generateTestHeaderString({
      payload,
      secret: valid ? "whsec_local_test" : "whsec_wrong",
    });
    return fetch(base + "/api/billing/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": signature,
      },
      body: payload,
    });
  };
  await t.test(
    "only signed billing changes entitlements; duplicate events are idempotent",
    async () => {
      assert.equal((await webhook("evt_bad", "active", false)).status, 400);
      assert.equal(
        (await (await req("/api/me", { cookie: cookieA })).json()).user.plan,
        "free",
      );
      assert.equal((await webhook("evt_active")).status, 200);
      assert.equal(
        (await (await req("/api/me", { cookie: cookieA })).json()).user.plan,
        "studio",
      );
      assert.equal((await webhook("evt_active")).status, 200);
      assert.equal(
        app.db.prepare("SELECT COUNT(*) AS n FROM events").get().n,
        1,
      );
    },
  );
  await t.test(
    "paid publishing works; exported ZIP is self contained and escapes content",
    async () => {
      const r = await req(`/api/stories/${storyId}/publish`, {
        method: "POST",
        cookie: cookieA,
      });
      assert.equal(r.status, 200);
      const preview = await (
        await req(`/api/preview/${storyId}`, { cookie: cookieA })
      ).json();
      assert.equal(preview.previewLimited, false);
      assert.equal(preview.slides.length, 6);
      assert.match((await r.json()).url, /present.html\?share=/);
      assert.equal((await req(`/api/public/${storyId}`)).status, 200);
      const download = await req(`/api/stories/${storyId}/download`, {
        cookie: cookieA,
      });
      assert.equal(download.status, 200);
      assert.match(download.headers.get("content-type"), /zip/);
      const files = unzipSync(new Uint8Array(await download.arrayBuffer()));
      for (const f of [
        "index.html",
        "deck.css",
        "reveal.js",
        "reveal.css",
        "notes.js",
        "LICENSE.reveal.txt",
      ])
        assert.ok(files[f]);
      const html = strFromU8(files["index.html"]);
      assert.match(html, /\\u003cscript\\u003e/);
      assert.doesNotMatch(html, /<script>alert/);
      assert.doesNotMatch(html, /https:\/\/cdn/);
    },
  );
  await t.test(
    "unpaid subscription states revoke hosted access and export access",
    async () => {
      await webhook("evt_past_due", "past_due");
      assert.equal((await req(`/api/public/${storyId}`)).status, 404);
      assert.equal(
        (await req(`/api/stories/${storyId}/download`, { cookie: cookieA }))
          .status,
        402,
      );
      assert.equal(
        (await req(`/api/stories/${storyId}`, { cookie: cookieA })).status,
        200,
      );
    },
  );
  await t.test("logout revokes the existing session", async () => {
    await req("/api/auth/logout", { method: "POST", cookie: cookieA });
    assert.equal((await req("/api/stories", { cookie: cookieA })).status, 401);
  });
});

test("schema and plain-text slide rendering reject unsafe structure", () => {
  assert.throws(() => validateStory(null));
  assert.throws(() =>
    validateStory({
      title: "Example",
      description: "Example",
      type: "toString",
      category: "Design",
      slides: [],
    }),
  );
  const story = {
    title: "Test",
    description: "A test story.",
    type: "Brand stories",
    category: "Design",
    slides: [
      {
        title: '<img onerror="x">',
        body: "& text",
        notes: "<script>bad</script>",
      },
      { title: "End", body: "Thank you", notes: "" },
    ],
  };
  const html = slideMarkup(validateStory(story));
  assert.match(html, /&lt;img/);
  assert.match(html, /&amp; text/);
  assert.doesNotMatch(html, /<img|<script>/);
});
