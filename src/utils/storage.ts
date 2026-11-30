const PREFIX = 'editor-starter';

/** 所有 session/local 读写共享实现，缓存命名空间与原系统隔离。 */
export function createStorage(storage: Storage, prefix = PREFIX) {
  const key = (field: string) => `${prefix}_${field}`;
  return {
    get<T = unknown>(field: string): T | null {
      const value = storage.getItem(key(field));
      if (value === null) return null;
      try {
        return JSON.parse(value) as T;
      } catch {
        return value as T;
      }
    },
    set(field: string, value: unknown) {
      const serialized = JSON.stringify(value);
      if (serialized === undefined) storage.removeItem(key(field));
      else storage.setItem(key(field), serialized);
    },
    remove(field: string) {
      storage.removeItem(key(field));
    },
  };
}

export const setSessionStorageItem = (field: string, value: unknown) =>
  createStorage(sessionStorage).set(field, value);
export const getSessionStorageItem = <T = unknown>(field: string) =>
  createStorage(sessionStorage).get<T>(field);
export const deleteSessionStorageItem = (field: string) =>
  createStorage(sessionStorage).remove(field);
export const setLocalStorageItem = (field: string, value: unknown) =>
  createStorage(localStorage).set(field, value);
export const getLocalStorageItem = <T = unknown>(field: string) =>
  createStorage(localStorage).get<T>(field);
export const deleteLocalStorageItem = (field: string) => createStorage(localStorage).remove(field);
export function updateStorage(field: string, key: string, value: unknown) {
  const current = getSessionStorageItem<Record<string, unknown>>(field);
  setSessionStorageItem(field, {
    ...(current && typeof current === 'object' ? current : {}),
    [key]: value,
  });
}
