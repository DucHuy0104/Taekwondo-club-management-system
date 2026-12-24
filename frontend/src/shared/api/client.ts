export interface ApiError {
  code: string;
  message: string;
  details: unknown[];
}

export function formatApiError(err: unknown, fallback: string): string {
  const apiErr = err as Partial<ApiError> | null | undefined;
  const baseMessage =
    typeof apiErr?.message === 'string' && apiErr.message.trim()
      ? apiErr.message.trim()
      : fallback;

  if (Array.isArray(apiErr?.details) && apiErr.details.length > 0) {
    const detailLines = apiErr.details
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
    if (detailLines.length > 0) {
      return `${baseMessage} ${detailLines.join(' ')}`;
    }
  }

  return baseMessage;
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

async function executeRequest(path: string, init?: RequestInit) {
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
}

let refreshInFlight: Promise<boolean> | null = null;

async function refreshSessionSingleFlight(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = executeRequest('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({}),
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  allowRefresh = true,
): Promise<T> {
  let response = await executeRequest(path, init);

  if (
    response.status === 401 &&
    allowRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed) {
      response = await executeRequest(path, init);
    }
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({
      code: 'UNKNOWN_ERROR',
      message: 'Không thể kết nối máy chủ.',
      details: [],
    }))) as ApiError;
    throw errorBody;
  }

  return (await response.json()) as T;
}
