// Browser-side fetch wrapper: never throws, always gives back a message a guest can read.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

export const OFFLINE_MESSAGE = "Couldn't reach the restaurant. Check your connection and try again.";
// On bad Wi-Fi a request can hang for a minute; give up sooner so buttons never stay stuck.
const REQUEST_TIMEOUT_MS = 10_000;

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined;
    const response = await fetch(url, { cache: "no-store", signal, ...init });
    const body = await response.json().catch(() => null);
    if (response.ok && body) return { ok: true, data: body as T };
    return {
      ok: false,
      status: response.status,
      error: body?.error ?? "Something went wrong. Please try again.",
    };
  } catch {
    // status 0 = the request never reached the server (offline, timed out).
    return { ok: false, status: 0, error: OFFLINE_MESSAGE };
  }
}

export function postJson<T>(url: string, body?: unknown): Promise<ApiResult<T>> {
  return apiRequest<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

// A dropped connection or a server hiccup, as opposed to a real answer like 404 or 401.
export function isConnectionProblem(result: ApiResult<unknown>): boolean {
  return !result.ok && (result.status === 0 || result.status >= 500);
}
