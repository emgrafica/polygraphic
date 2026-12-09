// Sites dispatch supplies and verifies these headers. They never come from
// request JSON, a story URL, or the browser workspace cookie.
export function accountIdentity(request) {
  const id = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email");
  if (!id || !email) return null;
  let name = email;
  const fullName = request.headers.get("oai-authenticated-user-full-name");
  if (
    fullName &&
    request.headers.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
  ) {
    try {
      name = decodeURIComponent(fullName);
    } catch {
      /* Display the verified email if the optional name is malformed. */
    }
  }
  return { id, email, name };
}
