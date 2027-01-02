import {
  illustrationPaths,
  canonicalIllustrationPath,
  illustrationStorageKey,
} from "../shared/illustration-paths.js";
export { illustrationPaths };
export const catalogueReady = (env) =>
  !env.STORY_ART || env.STORY_ART_READY === "1";
export function availableKnowledgeArtwork(story, env) {
  // Staged bucket rollout must never hide the public stories or request
  // artwork before all new objects have been uploaded and verified.
  if (
    story.sampleKind !== "knowledge-story" ||
    !env.STORY_ART ||
    env.KNOWLEDGE_ART_READY === "1"
  )
    return story;
  const { cover, illustrations, ...text } = story;
  return {
    ...text,
    illustrations: [],
    slides: story.slides.map(({ illustration, ...slide }) => slide),
  };
}
export function isVectorSVG(svg) {
  return (
    typeof svg === "string" &&
    /^<svg\b/.test(svg) &&
    /\bviewBox="[\d. -]+"/.test(svg) &&
    /<path\b/.test(svg) &&
    [...svg.matchAll(/\bfill="([^"]+)"/g)].every((m) =>
      ["#000", "#000000", "black", "none"].includes(m[1]),
    ) &&
    /<\/svg>$/.test(svg) &&
    !/<!|<\?|\b(?:href|style|on\w+)\s*=|url\s*\(|data:|javascript:/i.test(
      svg,
    ) &&
    [...svg.matchAll(/<\/?([\w:-]+)/g)].every((m) =>
      ["svg", "path", "g"].includes(m[1]),
    ) &&
    [...svg.matchAll(/\s([\w:-]+)\s*=/g)].every((m) =>
      [
        "xmlns",
        "width",
        "height",
        "viewBox",
        "d",
        "fill",
        "transform",
        "fill-rule",
        "clip-rule",
        "opacity",
      ].includes(m[1]),
    )
  );
}
export async function storyArtResponse(request, env) {
  const path = new URL(request.url).pathname;
  const upload = path.startsWith("/_studio/story-art/");
  const assetPath = upload ? path.replace("/_studio/", "/") : path;
  if (!illustrationPaths.has(assetPath) || !env.STORY_ART)
    return new Response("Not found", { status: 404 });
  if (upload) {
    if (canonicalIllustrationPath(assetPath) !== assetPath)
      return new Response("Not found", { status: 404 });
    if (
      !env.POLY_STORY_ART_UPLOAD_TOKEN ||
      request.headers.get("Authorization") !==
        `Bearer ${env.POLY_STORY_ART_UPLOAD_TOKEN}`
    )
      return new Response("Not found", { status: 404 });
    if (request.method === "GET") {
      const object = await env.STORY_ART.get(illustrationStorageKey(assetPath));
      if (!object) return new Response("Not found", { status: 404 });
      const bytes = await new Response(object.body).arrayBuffer();
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      const sha256 = [...hash]
        .map((n) => n.toString(16).padStart(2, "0"))
        .join("");
      return new Response(
        JSON.stringify({ src: assetPath, bytes: bytes.byteLength, sha256 }),
        {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "no-store",
          },
        },
      );
    }
    if (request.method !== "PUT")
      return new Response("Method not allowed", { status: 405 });
    const chunks = [];
    let size = 0;
    for await (const chunk of request.body || []) {
      size += chunk.byteLength;
      if (size > 4 * 1024 * 1024)
        return new Response("Too large", { status: 413 });
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const svg = new TextDecoder().decode(bytes);
    if (!isVectorSVG(svg))
      return new Response("Invalid vector artwork", { status: 400 });
    await env.STORY_ART.put(illustrationStorageKey(assetPath), bytes, {
      httpMetadata: {
        contentType: "image/svg+xml",
        cacheControl: "public,max-age=3600",
      },
    });
    return new Response(null, { status: 204 });
  }
  if (!["GET", "HEAD"].includes(request.method))
    return new Response("Method not allowed", { status: 405 });
  const object = await env.STORY_ART.get(illustrationStorageKey(assetPath));
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers({
    "Content-Type": "image/svg+xml",
    "Cache-Control": "public,max-age=3600",
  });
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  if (
    object.httpEtag &&
    request.headers.get("If-None-Match") === object.httpEtag
  )
    return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : object.body, {
    headers,
  });
}
