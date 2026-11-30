/** 时长允许超过 24 小时，支持负数；不等同于日期/一天内时刻。 */
export function timeToSeconds(value: string): number {
  const match = /^(-?)(\d+):([0-5]?\d):([0-5]?\d)$/.exec(value);
  if (!match) throw new RangeError(`无效的时长: ${value}`);
  return (match[1] ? -1 : 1) * (Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]));
}
export function secondsFormatTime(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError('秒数必须为有限数字');
  const seconds = Math.abs(Math.trunc(value));
  const parts = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return `${value < 0 && seconds ? '-' : ''}${parts.map((p) => String(p).padStart(2, '0')).join(':')}`;
}
export const addTime = (a: string, b: string) =>
  secondsFormatTime(timeToSeconds(a) + timeToSeconds(b));
export const minusTime = (a: string, b: string) =>
  secondsFormatTime(timeToSeconds(a) - timeToSeconds(b));
export const convertToHHMMSS = (value: string) => secondsFormatTime(timeToSeconds(value));
export const isValidTimeFormat = (value: string) => /^\d{2,}:[0-5]\d:[0-5]\d$/.test(value);
export function getTimeFormat(value: string) {
  const digits = value.replace(/\D/g, '').slice(-6).padStart(6, '0');
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4, 6)}`;
}
