import { getLocale as getUmiLocale } from '@umijs/max';
export const baseUrl = (process.env.UMI_APP_API_BASE_URL || '').replace(/\/$/, '');
export const getLocale = () => getUmiLocale() || 'zh-CN';
export function getConfigName(item?: { name?: string; us_name?: string }, lang = getLocale()) {
  if (!item) return '';
  return lang.startsWith('en') ? item.us_name || item.name || '' : item.name || '';
}
export function showUserName(name: string) {
  const parts = name.split('/');
  return getLocale().startsWith('en') ? parts[1] || parts[0] : parts[0];
}
export function formatSize(bytes: number, precision = 2) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes || 1) / Math.log(1024)), units.length - 1);
  return `${index ? (bytes / 1024 ** index).toFixed(precision) : bytes} ${units[index]}`;
}
