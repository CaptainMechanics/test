import { request } from '@umijs/max';
import type { RequestOptions } from '@umijs/max';
import { baseUrl } from '@/utils/base';

/** Resolve an API endpoint against the configured backend prefix. */
export function resolveBackendUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;

  const prefix = baseUrl.replace(/\/+$/, '');
  const endpoint = path.replace(/^\/+/, '');
  return prefix ? `${prefix}/${endpoint}` : `/${endpoint}`;
}

/** Backend requests use Umi's shared timeout and request interceptors. */
export function requestBackend<T = unknown>(path: string, options: RequestOptions = {}) {
  return request<T>(resolveBackendUrl(path), options);
}
