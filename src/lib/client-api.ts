// Browser-side fetch wrapper: never throws, always gives back a message a guest can read.

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

const OFFLINE_MESSAGE = "Couldn't reach the restaurant. Check your connection and try again.";

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, { cache: "no-store", ...init });
    const body = await response.json().catch(() => null);
    if (response.ok && body) return { ok: true, data: body as T };
    return {
      ok: false,
      status: response.status,
      error: body?.error ?? "Something went wrong. Please try again.",
    };
  } catch {
    // status 0 = the request never reached the server.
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
