const DATABASE_NAME = 'editor-starter-local-data';
const STORE_NAME = 'directories';
const HANDLE_KEY = 'mock-parent-directory';

export type MockFolderStatus = 'unsupported' | 'not-connected' | 'needs-permission' | 'connected';
type PermissionResult = 'granted' | 'denied' | 'prompt';
type DirectoryHandleWithPermissions = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionResult>;
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionResult>;
};
type DirectoryPickerWindow = Window & {
  showDirectoryPicker?: (options: {
    id: string;
    mode: 'readwrite';
    startIn: 'desktop';
  }) => Promise<FileSystemDirectoryHandle>;
};

let savedRoot: FileSystemDirectoryHandle | undefined;

function isSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof indexedDB !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function'
  );
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withHandleStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    let result: T;
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => {
      database.close();
      resolve(result);
    };
    transaction.onerror = () => {
      database.close();
      reject(transaction.error);
    };
    transaction.onabort = () => {
      database.close();
      reject(transaction.error);
    };
  });
}

function readSavedDirectory() {
  return withHandleStore<FileSystemDirectoryHandle | undefined>('readonly', (store) =>
    store.get(HANDLE_KEY),
  );
}

function saveDirectory(handle: FileSystemDirectoryHandle) {
  return withHandleStore<IDBValidKey>('readwrite', (store) => store.put(handle, HANDLE_KEY));
}

async function getPermission(handle: FileSystemDirectoryHandle) {
  const permissionHandle = handle as DirectoryHandleWithPermissions;
  const permission = await permissionHandle.queryPermission?.({ mode: 'readwrite' });
  return permission ?? 'prompt';
}

/** Choose the Desktop directory once and create/reuse its Mock subfolder. */
export async function connectMockDirectory(reselect = false) {
  if (!isSupported()) {
    throw new Error('当前浏览器不支持本地目录读写，请使用最新版 Chrome 或 Edge。');
  }

  const picker = (window as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) throw new Error('当前浏览器不支持目录选择。');
  // Call the picker/permission prompt directly from the click, before IndexedDB awaits.
  const root =
    !reselect && savedRoot
      ? savedRoot
      : await picker.call(window, {
          id: 'editor-starter-mock-directory',
          mode: 'readwrite',
          startIn: 'desktop',
        });
  const permissionHandle = root as DirectoryHandleWithPermissions;
  const permission = permissionHandle.requestPermission
    ? await permissionHandle.requestPermission({ mode: 'readwrite' })
    : await getPermission(root);
  if (permission !== 'granted') {
    throw new Error('没有获得 Mock 文件夹的读写权限。');
  }
  await root.getDirectoryHandle('Mock', { create: true });
  await saveDirectory(root);
  savedRoot = root;
}

export async function getMockDirectoryStatus(): Promise<MockFolderStatus> {
  if (!isSupported()) return 'unsupported';
  const directory = await readSavedDirectory();
  savedRoot = directory;
  if (!directory) return 'not-connected';
  try {
    if ((await getPermission(directory)) !== 'granted') return 'needs-permission';
    await directory.getDirectoryHandle('Mock', { create: true });
    return 'connected';
  } catch {
    return 'needs-permission';
  }
}

async function getConnectedDirectory() {
  if (!isSupported()) {
    throw new Error('当前浏览器不支持本地目录读写，请使用最新版 Chrome 或 Edge。');
  }
  const directory = await readSavedDirectory();
  if (!directory) throw new Error('请先连接桌面上的 Mock 文件夹。');
  if ((await getPermission(directory)) !== 'granted') {
    throw new Error('Mock 文件夹授权已失效，请重新连接本地数据目录。');
  }
  return directory.getDirectoryHandle('Mock', { create: true });
}

function getJsonPathParts(path: string) {
  if (path.startsWith('/') || path.startsWith('\\')) {
    throw new TypeError('文件路径必须相对于 Mock 文件夹。');
  }
  const parts = path.replaceAll('\\', '/').split('/');
  if (
    !parts.length ||
    parts.some(
      (part) => !part || part === '.' || part === '..' || /[<>:"|?*\x00-\x1f]/.test(part),
    ) ||
    !parts.at(-1)?.toLowerCase().endsWith('.json')
  ) {
    throw new TypeError('请提供 Mock 文件夹中的有效 JSON 文件路径。');
  }
  return parts;
}

async function getParentDirectory(
  root: FileSystemDirectoryHandle,
  pathParts: string[],
  create: boolean,
) {
  let directory = root;
  for (const segment of pathParts.slice(0, -1)) {
    directory = await directory.getDirectoryHandle(segment, { create });
  }
  return directory;
}

/** Read a JSON file from Desktop/Mock (for example, `users/list.json`). */
export async function requestLocalJson<T = unknown>(path: string): Promise<T> {
  const directory = await getConnectedDirectory();
  const parts = getJsonPathParts(path);
  const parent = await getParentDirectory(directory, parts, false);
  const fileHandle = await parent.getFileHandle(parts.at(-1) as string);
  const file = await fileHandle.getFile();
  return JSON.parse(await file.text()) as T;
}

/** Create or replace a JSON file inside Desktop/Mock. */
export async function saveLocalJson(path: string, value: unknown) {
  const content = JSON.stringify(value, null, 2);
  if (content === undefined) throw new TypeError('本地 JSON 数据无法序列化。');

  const directory = await getConnectedDirectory();
  const parts = getJsonPathParts(path);
  const parent = await getParentDirectory(directory, parts, true);
  const fileHandle = await parent.getFileHandle(parts.at(-1) as string, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(content);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
}

/** Delete a JSON file from Desktop/Mock. */
export async function deleteLocalJson(path: string) {
  const directory = await getConnectedDirectory();
  const parts = getJsonPathParts(path);
  const parent = await getParentDirectory(directory, parts, false);
  await parent.removeEntry(parts.at(-1) as string);
}
