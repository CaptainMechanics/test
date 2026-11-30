export * from './base';
export * from './cookie';
export * from './encrypt';
export * from './auth';
export * from './sort';
export * from './storage';
export * from './time';
export * from './timing';
export * from './tree';
export * from './url';
export * from './utils';
export { cloneDeep as deepCopy } from 'lodash';

export const isJSON = (value: unknown) => {
  if (typeof value !== 'string') return false;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object';
  } catch {
    return false;
  }
};

export function setObjValue(obj: Record<string, unknown>, keys: string[], value: unknown) {
  if (!keys.length) return value;
  let current = obj;
  keys.forEach((key, index) => {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw Error('无效属性路径');
    if (index === keys.length - 1) current[key] = value;
    else {
      if (!current[key] || typeof current[key] !== 'object') current[key] = {};
      current = current[key] as Record<string, unknown>;
    }
  });
  return obj;
}

/** 延续原函数将 false / 0 视为空的语义。 */
export function validateNull(value: unknown) {
  if (!value) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

export const clearEmoji = (value: string) =>
  value.replace(/\p{Extended_Pictographic}|[\u200B-\u200F\uFE00-\uFE0F]/gu, '');

/** 保留旧表格调用；新代码优先使用组件自己的 loading 属性。 */
export function showCubeLoading(visible: boolean) {
  const element = document.getElementById('loading-cube-container');
  if (element) element.style.display = visible ? 'block' : 'none';
}

export function enableTableRefresh(callback: () => void) {
  const listener = (event: StorageEvent) => {
    if (event.key === 'editor-starter:tableRefresh') callback();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
export const triggerTableRefresh = () =>
  localStorage.setItem('editor-starter:tableRefresh', crypto.randomUUID());
