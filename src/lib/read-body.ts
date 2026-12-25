// SERVER ONLY: reads a request's JSON, but never more than any form here can need. Use it instead of
// request.json(). Throws on a body that is too big or isn't JSON, so routes answer both the same way.

export const MAX_BODY_BYTES = 64 * 1024;

export async function readBody(request: Request) {
  const tooBig = () => new Error("The request body is too big.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) throw tooBig();
  if (!request.body) throw new Error("The request has no body.");

  // The length in the header may be missing or wrong, so count what really arrives.
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
