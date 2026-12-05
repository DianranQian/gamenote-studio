/* ------------------------------------------------------------------ */
/* 外置文件夹句柄持久化                                                  */
/* FileSystemDirectoryHandle 不能进 localStorage，但可以结构化克隆进        */
/* IndexedDB。下次打开时拿回句柄，再按浏览器权限决定是否重新扫描。          */
/* ------------------------------------------------------------------ */

const DB_NAME = 'gamenote-studio.folders';
const STORE = 'handles';

export type StoredFolder = {
  id: string;
  handle: FileSystemDirectoryHandle;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('无法打开本地文件夹数据库'));
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        let result: T | undefined;
        try {
          const request = action(store);
          if (request) request.onsuccess = () => (result = request.result);
        } catch (error) {
          db.close();
          reject(error);
          return;
        }
        transaction.oncomplete = () => {
          db.close();
          resolve(result);
        };
        transaction.onerror = () => {
          db.close();
          reject(transaction.error ?? new Error('文件夹数据库读写失败'));
        };
        transaction.onabort = () => {
          db.close();
          reject(transaction.error ?? new Error('文件夹数据库操作被取消'));
        };
      }),
  );
}

export async function saveFolderHandle(
  id: string,
  handle: FileSystemDirectoryHandle,
): Promise<void> {
  await runTransaction('readwrite', (store) => store.put({ id, handle }));
}

export async function deleteFolderHandle(id: string): Promise<void> {
  await runTransaction('readwrite', (store) => store.delete(id));
}

export async function listFolderHandles(): Promise<StoredFolder[]> {
  const rows = await runTransaction<StoredFolder[]>('readonly', (store) =>
    store.getAll(),
  );
  return Array.isArray(rows) ? rows : [];
}
