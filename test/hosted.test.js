import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFile, readdir } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
import { createService } from "../worker/service.js";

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
        body: { templateId: library.stories[1].id },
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
