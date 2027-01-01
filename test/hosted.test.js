import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile, readdir } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { createService } from "../worker/service.js";
import { accountIdentity } from "../worker/identity.js";

export function d1Adapter(db) {
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...values) {
          return {
            first: async () => stmt.get(...values) || null,
            all: async () => ({ results: stmt.all(...values) }),
            run: async () => ({
              meta: { changes: Number(stmt.run(...values).changes) },
            }),
          };
        },
      };
    },
  };
}
test("hosted drafts are durable, browser-private, editable and free during testing", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
    );
  const env = {
    DB: d1Adapter(db),
    STRIPE_SECRET_KEY: "must-not-enable-billing",
  };
  let handler = createService({
    "player-template.html":
      '<html lang="en"><script type="application/json" id="story-data">{}</script></html>',
    "reveal.js": "test runtime",
    "deck.css": "test theme",
    "LICENSE.reveal.txt": "MIT",
  });
  const call = (
    path,
    { method = "GET", cookie, body, origin = "https://stories.example" } = {},
  ) =>
    handler(
      new Request(`https://stories.example${path}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(!["GET", "HEAD"].includes(method)
            ? { Origin: origin, "Content-Type": "application/json" }
            : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      }),
      env,
    );
  const a = await call("/api/me"),
    b = await call("/api/me");
  const cookieA = a.headers.get("set-cookie").split(";")[0],
    cookieB = b.headers.get("set-cookie").split(";")[0];
  assert.match(a.headers.get("set-cookie"), /HttpOnly/);
  assert.match(a.headers.get("set-cookie"), /Secure/);
  assert.notEqual(cookieA, cookieB);
  let id, story;
  await t.test(
    "public library stays open while billing is hard disabled",
    async () => {
      assert.equal((await call("/api/library")).status, 200);
      const config = await (await call("/api/config")).json();
      assert.equal(config.testing, true);
      assert.equal(config.billingReady, false);
      assert.equal(
        (
          await call("/api/billing/checkout", {
            method: "POST",
            cookie: cookieA,
          })
        ).status,
        403,
      );
      assert.equal((await call("/api/stories")).status, 401);
    },
  );
  await t.test(
    "templates become private drafts and cross-browser access fails",
    async () => {
      const library = await (await call("/api/library")).json();
      const response = await call("/api/stories", {
        method: "POST",
        cookie: cookieA,
        body: {
          templateId: library.stories.find(
            (s) => s.id === "make-the-next-big-thing-make-sense",
          ).id,
        },
      });
      assert.equal(response.status, 201);
      story = await response.json();
      id = story.id;
      assert.equal(story.revision, 1);
      for (const [path, method] of [
        [`/api/stories/${id}`, "GET"],
        [`/api/stories/${id}`, "PUT"],
        [`/api/stories/${id}`, "DELETE"],
        [`/api/stories/${id}/publish`, "POST"],
        [`/api/stories/${id}/download`, "GET"],
        [`/api/preview/${id}`, "GET"],
      ])
        assert.equal(
          (
            await call(path, {
              method,
              cookie: cookieB,
              body: ["PUT", "POST"].includes(method) ? story : undefined,
            })
          ).status,
          404,
        );
      assert.equal((await call(`/api/public/${id}`)).status, 404);
    },
  );
  await t.test(
    "saved edits survive a new service instance and stale saves cannot overwrite them",
    async () => {
      story.title = "A story of my own";
      story.slides[0].title = "My opening slide";
      const saved = await call(`/api/stories/${id}`, {
        method: "PUT",
        cookie: cookieA,
        body: story,
      });
      assert.equal(saved.status, 200);
      const next = await saved.json();
      assert.equal(next.revision, 2);
      assert.equal(
        (
          await call(`/api/stories/${id}`, {
            method: "PUT",
            cookie: cookieA,
            body: { ...story, title: "An old version" },
          })
        ).status,
        409,
      );
      handler = createService({
        "player-template.html":
          '<html lang="en"><script type="application/json" id="story-data">{}</script></html>',
        "reveal.js": "test runtime",
        "deck.css": "test theme",
        "LICENSE.reveal.txt": "MIT",
      });
      story = await (
        await call(`/api/stories/${id}`, { cookie: cookieA })
      ).json();
      assert.equal(story.title, "A story of my own");
      assert.equal(story.slides[0].title, "My opening slide");
      const all = await (
        await call("/api/stories", { cookie: cookieA })
      ).json();
      assert.equal(all.stories[0].id, id);
    },
  );
  await t.test(
    "full presentation playback and exports need no subscription",
    async () => {
      const preview = await (
        await call(`/api/preview/${id}`, { cookie: cookieA })
      ).json();
      assert.equal(preview.previewLimited, false);
      assert.equal(preview.slides.length, 7);
      const exported = await call(`/api/stories/${id}/download`, {
        cookie: cookieA,
      });
      assert.equal(exported.status, 200);
      const files = unzipSync(new Uint8Array(await exported.arrayBuffer()));
      assert.match(strFromU8(files["index.html"]), /My opening slide/);
      assert.ok(files["LICENSE.reveal.txt"]);
    },
  );
  await t.test(
    "presentation settings survive save, restart and export; live sessions isolate ownership and notes",
    async () => {
      const saved = await (
        await call(`/api/stories/${id}`, { cookie: cookieA })
      ).json();
      const changed = {
        ...saved,
        presentation: {
          theme: "moon",
          transition: "zoom",
          zoom: true,
          search: true,
          rtl: true,
          autoSlide: 5000,
        },
        slides: saved.slides.map((s, i) => ({
          ...s,
          settings: { format: "text", vertical: i === 1, fragment: true },
          notes: "Presenter only",
        })),
      };
      const updated = await (
        await call(`/api/stories/${id}`, {
          method: "PUT",
          cookie: cookieA,
          body: changed,
        })
      ).json();
      assert.equal(updated.presentation.theme, "moon");
      handler = createService({
        "player-template.html":
          '<html><script type="application/json" id="story-data">{}</script></html>',
        "LICENSE.reveal.txt": "MIT",
      });
      const reloaded = await (
        await call(`/api/stories/${id}`, { cookie: cookieA })
      ).json();
      assert.equal(reloaded.presentation.autoSlide, 5000);
      assert.equal(reloaded.slides[1].settings.vertical, true);
      const session = await (
        await call(`/api/stories/${id}/live`, {
          method: "POST",
          cookie: cookieA,
        })
      ).json();
      assert.match(session.id, /^[a-f0-9-]{36}$/);
      assert.equal(
        (
          await call(`/api/stories/${id}/live`, {
            method: "POST",
            cookie: cookieB,
          })
        ).status,
        404,
      );
      const audience = await (await call("/api/live/" + session.id)).json();
      assert.equal(audience.story.title, reloaded.title);
      assert.ok(audience.story.slides.every((s) => s.notes === ""));
      assert.equal(
        (
          await call("/api/live/" + session.id, {
            method: "PUT",
            cookie: cookieB,
            body: { indexh: 1, indexv: 0, indexf: -1 },
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await call("/api/live/" + session.id, {
            method: "PUT",
            cookie: cookieA,
            body: { indexh: 1, indexv: 0, indexf: -1 },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await call("/api/live/" + session.id, {
            method: "PUT",
            cookie: cookieA,
            body: { indexh: 999, indexv: 0, indexf: -1 },
          })
        ).status,
        400,
      );
      const state = await (
        await call("/api/live/" + session.id + "?state=1")
      ).json();
      assert.equal(state.state.indexh, 1);
      assert.equal(state.story, undefined);
      assert.equal(
        (
          await call("/api/live/" + session.id, {
            method: "DELETE",
            cookie: cookieA,
          })
        ).status,
        200,
      );
      assert.equal((await call("/api/live/" + session.id)).status, 404);
      const next = await (
        await call(`/api/stories/${id}/live`, {
          method: "POST",
          cookie: cookieA,
        })
      ).json();
      db.prepare("UPDATE story_live_sessions SET expires=0 WHERE id=?").run(
        next.id,
      );
      assert.equal((await call("/api/live/" + next.id)).status, 404);
      const reset = await (
        await call(`/api/stories/${id}`, { cookie: cookieA })
      ).json();
      await call(`/api/stories/${id}`, {
        method: "PUT",
        cookie: cookieA,
        body: { ...reset, presentation: {} },
      });
    },
  );
  await t.test(
    "publishing is explicit and public viewers receive no editing access",
    async () => {
      assert.equal(
        (
          await call(`/api/stories/${id}/publish`, {
            method: "POST",
            cookie: cookieA,
          })
        ).status,
        200,
      );
      assert.equal((await call(`/api/public/${id}`)).status, 200);
      assert.equal(
        (await call(`/api/stories/${id}`, { method: "PUT", body: story }))
          .status,
        401,
      );
    },
  );
  await t.test(
    "cross-site writes and invalid stories are rejected",
    async () => {
      assert.equal(
        (
          await call("/api/stories", {
            method: "POST",
            cookie: cookieA,
            origin: "https://elsewhere.example",
            body: story,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call("/api/stories", {
            method: "POST",
            cookie: cookieA,
            body: { title: "No slides" },
          })
        ).status,
        400,
      );
      assert.equal(
        (
          await call(`/api/stories/${id}`, {
            method: "DELETE",
            cookie: cookieA,
          })
        ).status,
        200,
      );
      assert.equal((await call(`/api/public/${id}`)).status, 404);
    },
  );
});

test("accounts sync across devices and safely claim existing browser drafts", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
    );
  const env = { DB: d1Adapter(db) };
  let handler = createService();
  const call = (
    path,
    { method = "GET", cookie, body, account, headers = {} } = {},
  ) =>
    handler(
      new Request(`https://stories.example${path}`, {
        method,
        headers: {
          ...(cookie ? { Cookie: cookie } : {}),
          ...(account
            ? {
                "oai-authenticated-user-id": account,
                "oai-authenticated-user-email": `${account}@example.test`,
                "oai-authenticated-user-full-name": "Studio%20Owner",
                "oai-authenticated-user-full-name-encoding":
                  "percent-encoded-utf-8",
              }
            : {}),
          ...(!["GET", "HEAD"].includes(method)
            ? {
                Origin: "https://stories.example",
                "Content-Type": "application/json",
              }
            : {}),
          ...headers,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      }),
      env,
    );
  const guestA = await call("/api/me"),
    guestB = await call("/api/me");
  const cookieA = guestA.headers.get("set-cookie").split(";")[0],
    cookieB = guestB.headers.get("set-cookie").split(";")[0];
  const library = await (await call("/api/library")).json();
  const draftA = await (
    await call("/api/stories", {
      method: "POST",
      cookie: cookieA,
      body: { templateId: library.stories[0].id },
    })
  ).json();
  const draftB = await (
    await call("/api/stories", {
      method: "POST",
      cookie: cookieB,
      body: { templateId: library.stories[1].id },
    })
  ).json();
  await call(`/api/stories/${draftA.id}/publish`, {
    method: "POST",
    cookie: cookieA,
  });

  await t.test(
    "signing in links existing drafts without changing story IDs or public links",
    async () => {
      const me = await (
        await call("/api/me", { cookie: cookieA, account: "account-a" })
      ).json();
      assert.equal(me.user.account, true);
      assert.equal(me.user.email, "account-a@example.test");
      assert.equal(me.user.name, "Studio Owner");
      assert.equal(me.linkedDrafts, 1);
      assert.equal((await call(`/api/public/${draftA.id}`)).status, 200);
      const again = await (
        await call("/api/me", { cookie: cookieA, account: "account-a" })
      ).json();
      assert.equal(again.linkedDrafts, 0);
    },
  );
  await t.test(
    "the same account can open, edit and present a draft without the original browser cookie",
    async () => {
      handler = createService();
      assert.equal(
        (await call("/api/me", { account: "account-a" })).status,
        200,
      );
      const list = await (
        await call("/api/stories", { account: "account-a" })
      ).json();
      assert.equal(list.stories.length, 1);
      assert.equal(list.stories[0].id, draftA.id);
      const update = { ...list.stories[0], title: "Edited on another device" };
      assert.equal(
        (
          await call(`/api/stories/${draftA.id}`, {
            method: "PUT",
            account: "account-a",
            body: update,
          })
        ).status,
        200,
      );
      const original = await (
        await call(`/api/stories/${draftA.id}`, {
          cookie: cookieA,
          account: "account-a",
        })
      ).json();
      assert.equal(original.title, "Edited on another device");
      assert.equal(
        (await call(`/api/preview/${draftA.id}`, { account: "account-a" }))
          .status,
        200,
      );
      assert.equal(
        (
          await call(`/api/stories/${draftA.id}`, {
            method: "PUT",
            account: "account-a",
            body: update,
          })
        ).status,
        409,
      );
    },
  );
  await t.test(
    "other accounts cannot read, change, export or claim a signed-in user’s stories",
    async () => {
      await call("/api/me", { cookie: cookieB, account: "account-b" });
      await call("/api/me", { cookie: cookieA, account: "account-b" });
      const list = await (
        await call("/api/stories", { account: "account-b" })
      ).json();
      assert.deepEqual(
        list.stories.map((s) => s.id),
        [draftB.id],
      );
      for (const [path, method] of [
        [`/api/stories/${draftA.id}`, "GET"],
        [`/api/stories/${draftA.id}`, "PUT"],
        [`/api/stories/${draftA.id}`, "DELETE"],
        [`/api/stories/${draftA.id}/publish`, "POST"],
        [`/api/stories/${draftA.id}/download`, "GET"],
        [`/api/preview/${draftA.id}`, "GET"],
      ])
        assert.equal(
          (
            await call(path, {
              method,
              account: "account-b",
              cookie: cookieA,
              body: ["PUT", "POST"].includes(method) ? draftA : undefined,
            })
          ).status,
          404,
        );
    },
  );
  await t.test(
    "signing out revokes the old browser key’s access to claimed account drafts",
    async () => {
      assert.equal(
        (await call(`/api/stories/${draftA.id}`, { cookie: cookieA })).status,
        401,
      );
      assert.equal(
        (
          await call("/api/stories", {
            method: "POST",
            cookie: cookieA,
            body: draftA,
          })
        ).status,
        401,
      );
      const guest = await call("/api/me", { cookie: cookieA });
      const data = await guest.json();
      assert.equal(data.user.account, false);
      const newCookie = guest.headers.get("set-cookie").split(";")[0];
      assert.notEqual(newCookie, cookieA);
      assert.equal(
        (await (await call("/api/stories", { cookie: newCookie })).json())
          .stories.length,
        0,
      );
    },
  );
  await t.test(
    "a second browser’s existing drafts merge into the same account without duplication",
    async () => {
      const guest = await call("/api/me"),
        cookieC = guest.headers.get("set-cookie").split(";")[0];
      const draftC = await (
        await call("/api/stories", {
          method: "POST",
          cookie: cookieC,
          body: { templateId: library.stories[2].id },
        })
      ).json();
      const linked = await (
        await call("/api/me", { account: "account-a", cookie: cookieC })
      ).json();
      assert.equal(linked.linkedDrafts, 1);
      await call("/api/me", { account: "account-a", cookie: cookieC });
      const list = await (
        await call("/api/stories", { account: "account-a" })
      ).json();
      assert.equal(list.stories.length, 2);
      assert.ok(list.stories.some((s) => s.id === draftA.id));
      assert.ok(list.stories.some((s) => s.id === draftC.id));
    },
  );
  await t.test(
    "public content remains anonymous and account sign-in never enables billing",
    async () => {
      assert.equal((await call("/api/demo")).status, 200);
      assert.equal((await call("/api/library")).status, 200);
      assert.equal(
        (await (await call("/api/config")).json()).billingReady,
        false,
      );
      assert.equal(
        (
          await call("/api/billing/checkout", {
            method: "POST",
            account: "account-a",
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call(`/api/stories/${draftA.id}`, {
            headers: { "oai-authenticated-user-id": "account-a" },
          })
        ).status,
        401,
      );
    },
  );
});

test("optional display names are decoded safely and do not determine identity", () => {
  const request = new Request("https://stories.example/api/me", {
    headers: {
      "oai-authenticated-user-id": "stable-id",
      "oai-authenticated-user-email": "owner@example.test",
      "oai-authenticated-user-full-name": "%invalid",
      "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
    },
  });
  assert.deepEqual(accountIdentity(request), {
    id: "stable-id",
    email: "owner@example.test",
    name: "owner@example.test",
  });
  assert.equal(
    accountIdentity(new Request("https://stories.example/?account=stable-id")),
    null,
  );
});

test("email accounts preserve drafts across devices, isolate owners and revoke sessions", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
    );
  const env = { DB: d1Adapter(db) };
  const handler = createService();
  const call = (
    path,
    { method = "GET", cookie = "", body, headers = {} } = {},
  ) =>
    handler(
      new Request(`https://stories.example${path}`, {
        method,
        headers: {
          Cookie: cookie,
          Origin: "https://stories.example",
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
      env,
    );
  const credentials = {
    email: "owner@example.test",
    password: "a secure test password 2026",
  };
  const guest = (await call("/api/me")).headers.get("set-cookie").split(";")[0];
  const library = await (await call("/api/library")).json();
  const draft = await (
    await call("/api/stories", {
      method: "POST",
      cookie: guest,
      body: { templateId: library.stories[0].id },
    })
  ).json();
  const signup = await call("/api/auth/signup", {
    method: "POST",
    cookie: guest,
    body: credentials,
  });
  assert.equal(signup.status, 200);
  const session = signup.headers.get("set-cookie").split(";")[0];
  assert.match(
    signup.headers.get("set-cookie"),
    /HttpOnly; SameSite=Lax; Max-Age=604800; Secure/,
  );
  const me = await (
    await call("/api/me", { cookie: `${guest}; ${session}` })
  ).json();
  assert.equal(me.user.provider, "email");
  assert.equal(me.linkedDrafts, 1);
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: guest })).status,
    401,
  );
  const login = await call("/api/auth/login", {
    method: "POST",
    body: { ...credentials, email: "OWNER@EXAMPLE.TEST" },
  });
  assert.equal(login.status, 200);
  const secondSession = login.headers.get("set-cookie").split(";")[0];
  assert.notEqual(session, secondSession);
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: secondSession })).status,
    200,
  );
  assert.equal(
    (
      await call("/api/auth/login", {
        method: "POST",
        body: { ...credentials, password: "wrong password here" },
      })
    ).status,
    401,
  );
  assert.equal(
    (await call("/api/auth/signup", { method: "POST", body: credentials }))
      .status,
    409,
  );
  assert.equal(
    (
      await call("/api/auth/signup", {
        method: "POST",
        body: { email: "short@example.test", password: "short" },
      })
    ).status,
    400,
  );
  const other = await call("/api/auth/signup", {
    method: "POST",
    body: { ...credentials, email: "other@example.test" },
  });
  const otherCookie = other.headers.get("set-cookie").split(";")[0];
  await call("/api/me", { cookie: otherCookie });
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: otherCookie })).status,
    404,
  );
  const stored = db
    .prepare("SELECT * FROM email_accounts WHERE email=?")
    .get(credentials.email);
  assert.notEqual(stored.password_hash, credentials.password);
  assert.equal(
    db
      .prepare("SELECT * FROM email_sessions WHERE token_hash=?")
      .get(session.split("=")[1]),
    undefined,
  );
  await call("/api/auth/logout", { method: "POST", cookie: session });
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: session })).status,
    401,
  );
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: secondSession })).status,
    200,
  );
  db.prepare("UPDATE email_sessions SET expires=0").run();
  assert.equal(
    (await call(`/api/stories/${draft.id}`, { cookie: secondSession })).status,
    401,
  );
});

test("verification and password recovery use private, expiring, single-use links", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of (
    await readdir(new URL("../drizzle/", import.meta.url))
  ).sort())
    db.exec(
      await readFile(new URL(`../drizzle/${name}`, import.meta.url), "utf8"),
    );
  const messages = [],
    env = {
      DB: d1Adapter(db),
      RESEND_API_KEY: "test-not-a-real-key",
      AUTH_EMAIL_FROM: "POLYGRAPHIC <accounts@polygraphic.app>",
    };
  const handler = createService(
    {},
    {
      sendEmail: async (_env, message) => {
        messages.push(message);
      },
    },
  );
  const call = (
    action,
    body = {},
    cookie = "",
    origin = "https://polygraphic.app",
  ) =>
    handler(
      new Request(`https://polygraphic.app/api/${action}`, {
        method: "POST",
        headers: { Origin: origin, Cookie: cookie },
        body: JSON.stringify(body),
      }),
      env,
    );
  const get = (path, cookie) =>
    handler(
      new Request(`https://polygraphic.app/api/${path}`, {
        headers: { Cookie: cookie },
      }),
      env,
    );
  const credentials = {
    email: "verify@example.test",
    password: "a first secure password 2026",
  };
  const signed = await call("auth/signup", credentials);
  const cookie = signed.headers.get("set-cookie").split(";")[0];
  assert.equal((await signed.json()).verificationSent, true);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].kind, "verify");
  assert.equal(
    (await (await get("me", cookie)).json()).user.emailVerified,
    false,
  );
  assert.equal(
    db
      .prepare("SELECT * FROM account_email_tokens WHERE token_hash=?")
      .get(messages[0].token),
    undefined,
  );
  assert.equal(
    (
      await call(
        "auth/verify",
        { token: messages[0].token },
        "",
        "https://evil.example",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call("auth/reset", {
        token: messages[0].token,
        password: credentials.password,
        confirmPassword: credentials.password,
      })
    ).status,
    400,
  );
  assert.equal(
    (await call("auth/verify", { token: messages[0].token })).status,
    200,
  );
  assert.equal(
    (await (await get("me", cookie)).json()).user.emailVerified,
    true,
  );
  assert.equal(
    (await call("auth/verify", { token: messages[0].token })).status,
    400,
  );
  assert.equal(
    (await call("auth/resend-verification", {}, cookie)).status,
    200,
  );
  assert.equal(messages.length, 1);
  const other = await call("auth/signup", {
    ...credentials,
    email: "second@example.test",
  });
  const otherCookie = other.headers.get("set-cookie").split(";")[0];
  await get("me", otherCookie);
  const expiredVerify = messages.at(-1).token;
  db.prepare(
    "UPDATE account_email_tokens SET expires=0 WHERE kind='verify'",
  ).run();
  assert.equal(
    (await call("auth/verify", { token: expiredVerify })).status,
    400,
  );
  assert.equal(
    (await call("auth/resend-verification", {}, otherCookie)).status,
    200,
  );
  assert.equal(
    (await call("auth/verify", { token: messages.at(-1).token })).status,
    200,
  );
  const known = await (
    await call("auth/forgot-password", { email: credentials.email })
  ).json();
  const reset = messages.at(-1);
  assert.equal(reset.kind, "reset");
  const unknown = await (
    await call("auth/forgot-password", { email: "unknown@example.test" })
  ).json();
  assert.deepEqual(known, unknown);
  assert.equal(messages.at(-1), reset);
  const newPassword = "a different secure password 2026";
  assert.equal(
    (
      await call("auth/reset", {
        token: reset.token,
        password: newPassword,
        confirmPassword: "a mismatching password",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("auth/reset", {
        token: reset.token,
        password: newPassword,
        confirmPassword: newPassword,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call("auth/reset", {
        token: reset.token,
        password: newPassword,
        confirmPassword: newPassword,
      })
    ).status,
    400,
  );
  assert.equal((await get("stories", cookie)).status, 401);
  assert.equal((await call("auth/login", credentials)).status, 401);
  assert.equal(
    (await call("auth/login", { ...credentials, password: newPassword }))
      .status,
    200,
  );
  assert.equal((await get("stories", otherCookie)).status, 200);
  await call("auth/forgot-password", { email: credentials.email });
  const expiredReset = messages.at(-1).token;
  db.prepare(
    "UPDATE account_email_tokens SET expires=0 WHERE kind='reset'",
  ).run();
  assert.equal(
    (
      await call("auth/reset", {
        token: expiredReset,
        password: newPassword,
        confirmPassword: newPassword,
      })
    ).status,
    400,
  );
  for (let i = 0; i < 3; i++)
    await call("auth/forgot-password", { email: credentials.email });
  assert.equal(
    (await call("auth/forgot-password", { email: credentials.email })).status,
    429,
  );
  delete env.RESEND_API_KEY;
  assert.equal(
    (await call("auth/forgot-password", { email: "new@example.test" })).status,
    503,
  );
  assert.equal((await get("demo", "")).status, 200);
  assert.equal((await call("billing/checkout")).status, 403);
});
