export const API_BASE = `${process.env.EXPO_PUBLIC_API_URL ?? 'http://192.168.1.58:4000'}/api/v1`;

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
  retryable?: boolean;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;
  retryable: boolean;

  constructor(status: number, err: ApiErrorShape) {
    super(err.message);
    this.status = status;
    this.code = err.code;
    this.details = err.details;
    this.retryable = Boolean(err.retryable);
  }
}

let authToken: string | null = null;
let demoUserId = 'u_cust_1';

export function setApiAuth(token: string | null, userId?: string) {
  authToken = token;
  if (userId) demoUserId = userId;
}

export function getApiAuthState() {
  return { token: authToken, demoUserId };
}

export function createIdempotencyKey(prefix = 'kk') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function apiRequest<T>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    idempotencyKey?: string;
    asDemoUser?: string;
  }
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  } else {
    headers['x-demo-user-id'] = options?.asDemoUser ?? demoUserId;
  }
  if (options?.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options?.method ?? 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = (await res.json().catch(() => null)) as any;
  if (!res.ok) {
    const err: ApiErrorShape = payload?.error ?? {
      code: 'NETWORK_ERROR',
      message: 'Something went wrong. Please try again.',
      retryable: true,
    };
    throw new ApiError(res.status, err);
  }
  return payload.data as T;
}
