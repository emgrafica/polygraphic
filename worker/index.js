import { assets, projectAssets, speakerHashes } from "site-assets";
import { createService } from "./service.js";
import { storyArtResponse } from "./story-art.js";
const api = createService(projectAssets, {}, assets);
export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    let response;
    if (
      url.pathname.startsWith("/story-art/") ||
      url.pathname.startsWith("/_studio/story-art/")
    )
      response = await storyArtResponse(request, env);
    else if (url.pathname.startsWith("/api/"))
      response = await api(request, env, context);
    else {
      const path =
        url.pathname === "/"
          ? "/index.html"
          : url.pathname === "/present"
            ? "/present.html"
            : url.pathname;
      const asset = Object.hasOwn(assets, path) ? assets[path] : null;
      response =
        asset && ["GET", "HEAD"].includes(request.method)
          ? new Response(
              request.method === "HEAD"
                ? null
                : asset.base64
                  ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0))
                  : asset.body,
              {
                headers: {
                  "Content-Type": asset.type,
                  "Cache-Control": path.startsWith("/assets/")
                    ? "public,max-age=31536000,immutable"
                    : "no-cache",
                },
              },
            )
          : new Response("Not found", { status: 404 });
    }
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set(
      "Content-Security-Policy",
      `default-src 'self'; script-src 'self' ${speakerHashes}; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; media-src 'self' https:; frame-src 'self' https:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'`,
    );
    return response;
  },
};
