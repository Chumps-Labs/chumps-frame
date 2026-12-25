/** Finished films stay in this browser, so Download still works after a reload. */

const NAME = "chumps-films";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const request = act(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).finally(() => db.close());
  } catch {
    // Private windows can refuse storage. The file is still in memory for this visit.
    return null;
  }
}

export const keepFile = (key: string, blob: Blob) => run("readwrite", (store) => store.put(blob, key));
export const findFile = (key: string) => run<Blob | undefined>("readonly", (store) => store.get(key));
