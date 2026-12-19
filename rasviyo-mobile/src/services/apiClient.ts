import axios, { type AxiosError } from 'axios';
import { API_V1_URL } from '@/config/env';

let bearerToken: string | null = null;
let demoUserId: string | null = 'u_cust_1';

export function configureApiAuth(token: string | null, userId?: string | null) {
  bearerToken = token;
  if (userId !== undefined) demoUserId = userId;
}

export function createIdempotencyKey(prefix = 'rsv'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export class RasviyoApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status = 0, code = 'NETWORK_ERROR', retryable = true) {
    super(message);
    this.name = 'RasviyoApiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export const apiClient = axios.create({
  baseURL: API_V1_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  if (bearerToken) {
    config.headers.Authorization = `Bearer ${bearerToken}`;
  } else if (demoUserId) {
    config.headers['x-demo-user-id'] = demoUserId;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: { code?: string; message?: string; retryable?: boolean } }>) => {
    const status = error.response?.status ?? 0;
    const payload = error.response?.data?.error;
    return Promise.reject(
      new RasviyoApiError(
        payload?.message || (status === 0 ? 'Unable to connect to Rasviyo server.' : 'Request failed.'),
        status,
        payload?.code || (status === 0 ? 'OFFLINE' : 'API_ERROR'),
        payload?.retryable ?? status === 0
      )
    );
  }
);
