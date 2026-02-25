type StoredRecentFileHandle = {
  name: string;
  getFile: () => Promise<File>;
  isSameEntry?: (other: unknown) => Promise<boolean>;
};

type RecentFileRecord = {
  id: string;
  name: string;
  updatedAt: number;
  handle: StoredRecentFileHandle;
};

export type RecentFileSummary = {
  id: string;
  name: string;
};

const DB_NAME = 'vertex-recent-file-handles';
const DB_VERSION = 1;
const STORE_NAME = 'recentHandles';

function isJsdomEnvironment(): boolean {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
}

export function supportsRecentFileHandleStorage(): boolean {
  return typeof window !== 'undefined' && !isJsdomEnvironment() && 'indexedDB' in window;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

async function openDb(): Promise<IDBDatabase> {
  if (!supportsRecentFileHandleStorage()) {
    throw new Error('Recent file storage unavailable');
  }

  return await new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open recent file database'));
  });
}

function summarizeRecords(records: RecentFileRecord[], limit: number): RecentFileSummary[] {
  return records
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit)
    .map((record) => ({ id: record.id, name: record.name }));
}

async function readAllRecords(db: IDBDatabase): Promise<RecentFileRecord[]> {
  const tx = db.transaction(STORE_NAME, 'readonly');
  const store = tx.objectStore(STORE_NAME);
  const request = store.getAll() as IDBRequest<RecentFileRecord[]>;
  const records = await requestToPromise(request);
  await transactionDone(tx);
  return Array.isArray(records) ? records : [];
}

async function rewriteRecords(db: IDBDatabase, records: RecentFileRecord[]): Promise<void> {
  const tx = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.clear();
  for (const record of records) {
    store.put(record);
  }
  await transactionDone(tx);
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `recent-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function isSameHandle(a: StoredRecentFileHandle, b: StoredRecentFileHandle): Promise<boolean> {
  if (typeof a.isSameEntry === 'function') {
    try {
      return await a.isSameEntry(b);
    } catch {
      return false;
    }
  }
  return false;
}

export async function listRecentFileHandles(limit: number): Promise<RecentFileSummary[]> {
  if (!supportsRecentFileHandleStorage()) {
    return [];
  }

  const db = await openDb();
  try {
    const records = await readAllRecords(db);
    return summarizeRecords(records, limit);
  } finally {
    db.close();
  }
}

export async function rememberRecentFileHandle(
  handle: StoredRecentFileHandle,
  fileName: string,
  limit: number
): Promise<RecentFileSummary[]> {
  if (!supportsRecentFileHandleStorage()) {
    return [];
  }

  const db = await openDb();
  try {
    const existing = await readAllRecords(db);
    let existingId: string | null = null;

    for (const record of existing) {
      if (await isSameHandle(record.handle, handle)) {
        existingId = record.id;
        break;
      }
    }

    const now = Date.now();
    const nextId = existingId ?? generateId();
    const filtered = existing.filter((record) => record.id !== nextId);
    const nextRecords = [
      {
        id: nextId,
        name: fileName,
        updatedAt: now,
        handle
      },
      ...filtered
    ]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, Math.max(1, limit));

    await rewriteRecords(db, nextRecords);
    return summarizeRecords(nextRecords, limit);
  } finally {
    db.close();
  }
}

export async function getRecentFileHandleById(id: string): Promise<StoredRecentFileHandle | null> {
  if (!supportsRecentFileHandleStorage()) {
    return null;
  }

  const db = await openDb();
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id) as IDBRequest<RecentFileRecord | undefined>;
    const record = await requestToPromise(request);
    await transactionDone(tx);
    return record?.handle ?? null;
  } finally {
    db.close();
  }
}

export async function removeRecentFileHandle(id: string, limit: number): Promise<RecentFileSummary[]> {
  if (!supportsRecentFileHandleStorage()) {
    return [];
  }

  const db = await openDb();
  try {
    const existing = await readAllRecords(db);
    const nextRecords = existing.filter((record) => record.id !== id);
    await rewriteRecords(db, nextRecords);
    return summarizeRecords(nextRecords, limit);
  } finally {
    db.close();
  }
}
