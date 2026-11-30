import { getSessionStorageItem, setSessionStorageItem, deleteSessionStorageItem } from './storage';

export const getAuthorization = () => getSessionStorageItem<string>('Authorization') || '';
export function setAuthorization(token: string) {
  if (token) setSessionStorageItem('Authorization', token);
  else deleteSessionStorageItem('Authorization');
}
