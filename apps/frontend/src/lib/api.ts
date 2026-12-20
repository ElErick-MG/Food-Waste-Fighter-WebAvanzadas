export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL || API_BASE_URL;

export const TOKEN_STORAGE_KEY = 'fwf_access_token';

export interface ApiError extends Error {
  status: number;
  details?: unknown;
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // storage disabled
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    query?: Record<string, string | number | undefined | null>;
  } = {},
): Promise<T> {
  const url = new URL(path, API_BASE_URL);
  if (options.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(url.toString(), {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const rawMsg = Array.isArray(data?.message)
      ? data.message[0]
      : data?.message || 'No se pudo completar la solicitud.';
    const error = new Error(String(rawMsg)) as ApiError;
    error.status = response.status;
    error.details = data;
    throw error;
  }

  return data as T;
}
