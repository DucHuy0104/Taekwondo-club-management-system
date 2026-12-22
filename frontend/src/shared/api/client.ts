export interface ApiError {
  code: string;
  message: string;
  details: unknown[];
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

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
