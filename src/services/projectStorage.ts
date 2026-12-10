export interface CustomStoreProject {
  id: string;
  storeNumero: string;
  name: string;
  sizeBytes: number;
  addedAt: string;
  blob: Blob;
}

const DB_NAME = 'stz-engenharia-projetos';
const STORE_NAME = 'custom-projects';
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const os = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        os.createIndex('storeNumero', 'storeNumero', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erro ao abrir armazenamento local.'));
  });
}

export async function listCustomProjects(storeNumero: string): Promise<CustomStoreProject[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const os = tx.objectStore(STORE_NAME);
      const index = os.index('storeNumero');
      const req = index.getAll(storeNumero.trim());
      req.onsuccess = () => resolve((req.result as CustomStoreProject[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function addCustomProject(
  storeNumero: string,
  file: File,
): Promise<CustomStoreProject> {
  const db = await openDb();
  const record: CustomStoreProject = {
    id: `local-${storeNumero.trim()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    storeNumero: storeNumero.trim(),
    name: file.name,
    sizeBytes: file.size,
    addedAt: new Date().toISOString(),
    blob: file,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const os = tx.objectStore(STORE_NAME);
    const req = os.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  return record;
}

export async function deleteCustomProject(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const os = tx.objectStore(STORE_NAME);
    const req = os.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
