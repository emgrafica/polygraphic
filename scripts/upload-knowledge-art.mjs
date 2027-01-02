// Temporary authorised bucket bootstrap. Configuration is accepted on hidden
// stdin only; the secret is never written to a file, argv or diagnostic output.
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
if (process.stdin.isTTY) process.stdin.setRawMode(true);
console.log(
  "Ready for artwork upload configuration on stdin (input is hidden).",
);
const configuration = await new Promise((resolve, reject) => {
  let input = "";
  const receive = (chunk) => {
    input += chunk.toString();
    if (/[\r\n]/.test(input)) {
      process.stdin.off("data", receive);
      process.stdin.pause();
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      try {
        resolve(JSON.parse(input.trim()));
      } catch {
        reject(Error("Invalid upload configuration"));
      }
    }
  };
  process.stdin.on("data", receive);
  process.stdin.resume();
});
const { token, origin } = configuration;
if (!/^[a-f0-9]{64}$/.test(token) || origin !== "https://polygraphic.app")
  throw Error("Invalid production upload configuration");
const manifest = JSON.parse(
  await fs.readFile("content/knowledge/illustration-manifest.json", "utf8"),
);
if (manifest.assets.length !== 342)
  throw Error("Complete the 342-image manifest before uploading.");
const hash = (b) => createHash("sha256").update(b).digest("hex");
let index = 0,
  verified = 0;
const failures = [];
async function worker() {
  while (index < manifest.assets.length) {
    const asset = manifest.assets[index++];
    try {
      const bytes = await fs.readFile("public" + asset.src);
      if (hash(bytes) !== asset.sha256) throw Error("Local hash mismatch");
      const headers = { Authorization: "Bearer " + token };
      const check = await fetch(origin + "/_studio" + asset.src, {
        headers,
        signal: AbortSignal.timeout(60000),
      });
      const existing = check.ok ? await check.json() : null;
      if (existing?.sha256 !== asset.sha256) {
        let success = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          const response = await fetch(origin + "/_studio" + asset.src, {
            method: "PUT",
            headers: { ...headers, "Content-Type": "image/svg+xml" },
            body: bytes,
            signal: AbortSignal.timeout(60000),
          });
          if (response.status === 204) {
            success = true;
            break;
          }
          if (response.status < 500)
            throw Error("Upload HTTP " + response.status);
        }
        if (!success) throw Error("Upload failed after three attempts");
      }
      const stored = await fetch(origin + "/_studio" + asset.src, {
        headers,
        signal: AbortSignal.timeout(60000),
      });
      if (!stored.ok || (await stored.json()).sha256 !== asset.sha256)
        throw Error("Bucket hash mismatch");
      const publicAsset = await fetch(
        origin + asset.src + "?revision=" + asset.sha256,
        { signal: AbortSignal.timeout(60000) },
      );
      if (
        !publicAsset.ok ||
        !publicAsset.headers.get("Content-Type")?.startsWith("image/svg+xml")
      )
        throw Error("Public SVG HTTP " + publicAsset.status);
      if (
        hash(new Uint8Array(await publicAsset.arrayBuffer())) !== asset.sha256
      )
        throw Error("Public SVG hash mismatch");
      verified++;
      if (verified % 12 === 0)
        console.log(`${verified}/342 SVGs uploaded and publicly hash-verified`);
    } catch (error) {
      failures.push({ id: asset.id, error: error.message });
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
await fs.mkdir("../../work/knowledge-illustrations", { recursive: true });
const result = {
  verified,
  expected: 342,
  failures,
  date: new Date().toISOString(),
};
await fs.writeFile(
  "../../work/knowledge-illustrations/upload-result.json",
  JSON.stringify(result, null, 2) + "\n",
);
console.log(JSON.stringify(result));
if (failures.length) process.exitCode = 1;
