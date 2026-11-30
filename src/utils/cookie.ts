export function getCookies(cookie = document.cookie): Record<string, string> {
  const result: Record<string, string> = {};
  for (const entry of cookie.split(';')) {
    const separator = entry.indexOf('=');
    if (separator < 0) continue;
    const key = entry.slice(0, separator).trim();
    const value = entry.slice(separator + 1);
    try {
      result[key] = decodeURIComponent(value);
    } catch {
      result[key] = value;
    }
  }
  return result;
}
export const getCookieVal = (key?: string) => (key ? (getCookies()[key] ?? '') : '');
