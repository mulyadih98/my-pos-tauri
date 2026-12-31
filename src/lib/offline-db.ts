const DB_NAME = 'mypos_offline_db';
const DB_VERSION = 1;

export type CatalogStoreName = 'catalog_barang' | 'catalog_promos' | 'catalog_members';
export type PendingTxStatus = 'PENDING' | 'SYNCING' | 'FAILED';

export interface PendingTransaction {
  clientTxId: string;
  invoice: string;
  createdAt: string;
  kasirNama?: string;
  total: number;
  metodePembayaran: string;
  itemCount: number;
  payload: Record<string, unknown>;
  status: PendingTxStatus;
  retryCount: number;
  lastError?: string;
  updatedAt: string;
}

interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDB(): Promise<IDBDatabase> {
  if (!isIndexedDBAvailable()) {
    return Promise.reject(new Error('IndexedDB tidak tersedia di lingkungan ini'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('catalog_barang')) {
        db.createObjectStore('catalog_barang', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('catalog_promos')) {
        db.createObjectStore('catalog_promos', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('catalog_members')) {
        db.createObjectStore('catalog_members', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('pending_transactions')) {
        const store = db.createObjectStore('pending_transactions', { keyPath: 'clientTxId' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Gagal membuka IndexedDB'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Transaksi IndexedDB gagal'));
    tx.onabort = () => reject(tx.error || new Error('Transaksi IndexedDB dibatalkan'));
  });
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await openDB();
  const tx = db.transaction('meta', 'readwrite');
  const record: MetaRecord = { key, value, updatedAt: new Date().toISOString() };
  tx.objectStore('meta').put(record);
  await txDone(tx);
}

export async function getMeta<T = unknown>(key: string): Promise<T | null> {
  if (!isIndexedDBAvailable()) return null;
  const db = await openDB();
  const tx = db.transaction('meta', 'readonly');
  const res = await reqToPromise(tx.objectStore('meta').get(key));
  return res ? ((res as MetaRecord).value as T) : null;
}

export async function saveCatalogSnapshot<T extends { id: string }>(
  storeName: CatalogStoreName,
  items: T[]
): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await openDB();
  const tx = db.transaction([storeName, 'meta'], 'readwrite');
  const store = tx.objectStore(storeName);
  store.clear();
  for (const item of items) {
    if (item && item.id) {
      store.put(item);
    }
  }
  const now = new Date().toISOString();
  tx.objectStore('meta').put({ key: `sync_${storeName}`, value: now, updatedAt: now } as MetaRecord);
  tx.objectStore('meta').put({ key: 'lastCatalogSyncAt', value: now, updatedAt: now } as MetaRecord);
  await txDone(tx);
}

export async function getCatalogSnapshot<T = any>(storeName: CatalogStoreName): Promise<T[]> {
  if (!isIndexedDBAvailable()) return [];
  const db = await openDB();
  const tx = db.transaction(storeName, 'readonly');
  const items = await reqToPromise(tx.objectStore(storeName).getAll());
  return (items as T[]) || [];
}

/**
 * Kurangi estimasi stok barang secara optimistik di cache lokal setelah checkout offline.
 */
export async function decrementLocalBarangStock(
  items: Array<{ barangId: string; qty: number; konversi?: number }>
): Promise<void> {
  if (!isIndexedDBAvailable() || items.length === 0) return;
  const db = await openDB();
  const tx = db.transaction('catalog_barang', 'readwrite');
  const store = tx.objectStore('catalog_barang');

  const deductions = new Map<string, number>();
  for (const item of items) {
    const konversi = item.konversi && item.konversi > 0 ? item.konversi : 1;
    const totalDeduct = item.qty * konversi;
    deductions.set(item.barangId, (deductions.get(item.barangId) || 0) + totalDeduct);
  }

  for (const [barangId, deduct] of deductions.entries()) {
    const existing = (await reqToPromise(store.get(barangId))) as any;
    if (existing && typeof existing.stok === 'number') {
      existing.stok = existing.stok - deduct;
      store.put(existing);
    }
  }

  await txDone(tx);
}

export async function enqueuePendingTransaction(entry: PendingTransaction): Promise<void> {
  const db = await openDB();
  const tx = db.transaction('pending_transactions', 'readwrite');
  tx.objectStore('pending_transactions').put(entry);
  await txDone(tx);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('mypos:outbox-changed'));
  }
}

export async function getPendingTransactions(): Promise<PendingTransaction[]> {
  if (!isIndexedDBAvailable()) return [];
  const db = await openDB();
  const tx = db.transaction('pending_transactions', 'readonly');
  const all = (await reqToPromise(tx.objectStore('pending_transactions').getAll())) as PendingTransaction[];
  return (all || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function updatePendingTransaction(
  clientTxId: string,
  patch: Partial<PendingTransaction>
): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await openDB();
  const tx = db.transaction('pending_transactions', 'readwrite');
  const store = tx.objectStore('pending_transactions');
  const existing = (await reqToPromise(store.get(clientTxId))) as PendingTransaction | undefined;
  if (existing) {
    store.put({
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }
  await txDone(tx);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('mypos:outbox-changed'));
  }
}

export async function deletePendingTransaction(clientTxId: string): Promise<void> {
  if (!isIndexedDBAvailable()) return;
  const db = await openDB();
  const tx = db.transaction('pending_transactions', 'readwrite');
  tx.objectStore('pending_transactions').delete(clientTxId);
  await txDone(tx);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('mypos:outbox-changed'));
  }
}
