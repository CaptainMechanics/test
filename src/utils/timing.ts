import { debounce, throttle as lodashThrottle } from 'lodash';

// 每个包装函数独立管理计时器，避免原实现中的全局 timer / flag 相互影响。
export { debounce };
export function throttle<T extends (...args: never[]) => unknown>(fn: T, delay: number) {
  return lodashThrottle(fn, delay, { leading: true, trailing: false });
}
export function throttleEnd<T extends (...args: never[]) => unknown>(fn: T, delay: number) {
  return lodashThrottle(fn, delay, { leading: false, trailing: true });
}
/** 原 debouncedFn 实际为首次立即执行、窗口末次补执行的节流。 */
export function debouncedFn<T extends (...args: never[]) => unknown>(fn: T, delay: number) {
  return lodashThrottle(fn, delay, { leading: true, trailing: true });
}
