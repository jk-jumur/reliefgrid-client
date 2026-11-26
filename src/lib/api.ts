export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export const apiBaseUrl = API_URL;

export const apiUrl = (path: string): string => {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;
};

const parseError = async (response: Response): Promise<ApiError> => {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return new ApiError(
      response.statusText || "The server could not complete the request.",
      response.status,
    );
  }

  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    const nestedError =
      typeof record.error === "object" && record.error !== null
        ? (record.error as Record<string, unknown>)
        : null;
    const message =
      (typeof record.message === "string" && record.message) ||
      (nestedError && typeof nestedError.message === "string"
        ? nestedError.message
        : null) ||
      response.statusText ||
      "The server could not complete the request.";
    return new ApiError(message, response.status, record.errors);
  }

  return new ApiError(
    response.statusText || "The server could not complete the request.",
    response.status,
  );
};

export async function apiFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  if (
    init.body &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    apiUrl(`/api${path.startsWith("/") ? path : `/${path}`}`),
    {
      ...init,
      headers,
      cache: "no-store",
    },
  );

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}

export async function authFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(apiUrl(`/api/auth/${path}`), {
    ...init,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}
