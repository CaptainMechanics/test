type Params = Record<string, string | number | boolean | null | undefined>;

function splitUrl(url: string) {
  const hashAt = url.indexOf('#');
  const before = hashAt < 0 ? url : url.slice(0, hashAt);
  const hash = hashAt < 0 ? '' : url.slice(hashAt);
  const base = before.split('?')[0];
  const search = new URLSearchParams(
    before.includes('?') ? before.slice(before.indexOf('?') + 1) : '',
  );
  const hashBase = hash.split('?')[0];
  const hashSearch = new URLSearchParams(
    hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '',
  );
  return { base, search, hashBase, hashSearch };
}

/** 同时读取普通 query 与 hash 路由参数，同名时以 hash 参数为准。 */
export function getUrlParams(url = window.location.href): Record<string, string> {
  const { search, hashSearch } = splitUrl(url);
  return { ...Object.fromEntries(search), ...Object.fromEntries(hashSearch) };
}

export function getUrlParam(url: string, key: string): string {
  return getUrlParams(url)[key] ?? '';
}

/** 旧 getParams 区分缺失参数 null 与空字符串。 */
export function getParams(url: string, key: string): string | null {
  return getUrlParams(url)[key] ?? null;
}

export function getHashRequestUrl(url = window.location.href) {
  return Object.fromEntries(splitUrl(url).hashSearch);
}

export function addUrlParams(url: string, params: Params): string {
  const { base, search, hashBase, hashSearch } = splitUrl(url);
  const target = hashBase.startsWith('#/') ? hashSearch : search;
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      search.delete(key);
      hashSearch.delete(key);
    } else {
      // 清除普通 query 中的同名值，避免同时存在两份。
      if (target === hashSearch) search.delete(key);
      target.set(key, String(value));
    }
  }
  const query = search.toString();
  const hashQuery = hashSearch.toString();
  return `${base}${query ? `?${query}` : ''}${hashBase}${hashQuery ? `?${hashQuery}` : ''}`;
}

export function updateUrl(params: Params) {
  const normalized = Object.fromEntries(
    Object.entries(params).map(([k, v]) => [k, v === '' ? null : v]),
  );
  const url = addUrlParams(window.location.href, normalized);
  window.history.replaceState(window.history.state, '', url);
  return url;
}
