// Isolated local integration check. Never uses customer credentials or production data.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { unzipSync, strFromU8 } from "fflate";
const base = "http://127.0.0.1:4318";
let cookie;
async function request(path, { method = "GET", body } = {}) {
  const r = await fetch(base + path, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(["GET", "HEAD"].includes(method)
        ? {}
        : { Origin: base, "Content-Type": "application/json" }),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw Error(path + ": " + r.status + " " + (await r.text()));
  return r;
}
const me = await request("/api/me");
cookie = me.headers.get("set-cookie").split(";")[0];
const story = await (
  await request("/api/stories", {
    method: "POST",
    body: {
      title: "A small idea. A wider view.",
      description: "An original local presentation-feature test.",
      type: "Ideas & perspectives",
      category: "Design",
      presentation: {
        theme: "polygraphic",
        transition: "fade",
        zoom: true,
        search: true,
        math: true,
        highlight: true,
        keyboardBindings: { 78: "next" },
      },
      slides: [
        {
          title: "A small idea.",
          body: "A clear thought can open a conversation.\n\nGive it room to grow.",
          settings: { fragment: true },
          notes: "A private note.",
        },
        {
          title: "A closer look.",
          body: '<p>Maths: \\(x^2 + y^2 = z^2\\)</p><p class="fragment">One step at a time.</p><script>alert("unsafe")</script>',
          settings: { format: "html", vertical: true },
        },
        {
          title: "Make the pattern visible.",
          body: '```javascript [1|2]\nconst idea = "yours";\nconsole.log(idea);\n```',
          settings: { format: "markdown" },
        },
        {
          title: "Take the next step.",
          body: "Tell your story. Invite a response.",
        },
      ],
    },
  })
).json();
const read = await (await request("/api/stories/" + story.id)).json();
assert.equal(read.presentation.transition, "fade");
assert.equal(read.slides[1].settings.vertical, true);
const res = await request("/api/stories/" + story.id + "/download");
const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
const html = strFromU8(files["index.html"]);
assert.match(html, /\\u003cscript/);
assert.doesNotMatch(html, /<script>alert/);
const data = html.match(
  /<script type="application\/json" id="story-data">([\s\S]*?)<\/script>/,
)[1];
assert.equal(JSON.parse(data).title, story.title);
assert.ok(Object.keys(files).some((n) => n.includes("katex.min.js")));
assert.ok(Object.keys(files).some((n) => n.endsWith(".woff2")));
assert.ok(files["licenses/LICENSE.highlight.txt"]);
assert.ok(files["LICENSE.dompurify.txt"]);
const folder = "/private/tmp/polygraphic-export-qa";
for (const [name, bytes] of Object.entries(files)) {
  if (name.includes("..") || name.startsWith("/"))
    throw Error("Unsafe archive path");
  const target = join(folder, name);
  await mkdir(target.slice(0, target.lastIndexOf("/")), { recursive: true });
  await writeFile(target, bytes);
}
const config = await (await request("/api/config")).json();
assert.equal(config.billingReady, false);
console.log(
  JSON.stringify({
    passed: true,
    preview: base + "/present.html?preview=" + story.id,
    exportFolder: folder,
    files: Object.keys(files).length,
    billingReady: config.billingReady,
  }),
);
