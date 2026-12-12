/* The disk library: disks the console fetches from a catalogue at run time and keeps for offline play, rather than
   bundling them into the build. The catalogue and disk files are the shapes in tools/disks/README.md (format 1), so
   PGD's own /disks/v1 and any other site's catalogue (a game store, say) work the same way.

   - fetchCatalogue reads a catalogue, checks its shape and, given public keys, its Ed25519 signature.
   - installDisk downloads one disk file, checks its size and SHA-256 against the catalogue, and keeps it in a store.
   - The store is IndexedDB in the browser (openIdbStore); memoryStore is for tests and hosts with no IndexedDB.
     Installed disks are read back with readSource({ pgdisk }) and put in the box like any inserted disk.

   DOM-free apart from openIdbStore, so the unit tests run it under Node. */

/** One disk in a catalogue (index.json `disks[]`). */
export interface CatalogueEntry {
  id: string;
  version: number;
  contract: number;
  rating: string;
  sha256: string;
  bytes: number;
  /** the disk file, relative to the catalogue's own URL */
  url: string;
  page?: string;
}

export interface Catalogue {
  format: 1;
  disks: CatalogueEntry[];
}

/** A disk kept for offline play. */
export interface InstalledDisk {
  id: string;
  version: number;
  sha256: string;
  /** the catalogue it came from, so an update check knows where to look */
  catalogue: string;
  installedAt: number;
  bytes: Uint8Array;
}

/** Where installed disks are kept. */
export interface DiskStore {
  get(id: string): Promise<InstalledDisk | undefined>;
  put(disk: InstalledDisk): Promise<void>;
  remove(id: string): Promise<void>;
  list(): Promise<InstalledDisk[]>;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const ID = /^[a-z0-9][a-z0-9-]{0,31}$/;
const HEX64 = /^[0-9a-f]{64}$/;
/** The largest disk file the console will download: well above today's biggest (about 100 KB). */
export const MAX_DISK_BYTES = 4 * 1024 * 1024;

/** Check a catalogue's shape. Entries this console can't run (another contract) are kept: the caller decides. */
export function parseCatalogue(json: unknown): Catalogue {
  const c = json as Record<string, any>;
  if (!c || typeof c !== 'object' || c.format !== 1) throw new Error('not a format 1 disk catalogue');
  if (!Array.isArray(c.disks)) throw new Error('catalogue has no disks list');
  const seen = new Set<string>();
  const disks = c.disks.map((d: Record<string, any>, i: number): CatalogueEntry => {
    const at = `catalogue disk ${i}`;
    if (!d || typeof d !== 'object') throw new Error(`${at} is not an object`);
    if (typeof d.id !== 'string' || !ID.test(d.id)) throw new Error(`${at} has a bad id`);
    if (seen.has(d.id)) throw new Error(`catalogue lists "${d.id}" twice`);
    seen.add(d.id);
    if (!Number.isInteger(d.version) || d.version < 1) throw new Error(`"${d.id}" has a bad version`);
    if (!Number.isInteger(d.contract) || d.contract < 1) throw new Error(`"${d.id}" has a bad contract`);
    if (typeof d.sha256 !== 'string' || !HEX64.test(d.sha256)) throw new Error(`"${d.id}" has a bad sha256`);
    if (!Number.isInteger(d.bytes) || d.bytes < 1 || d.bytes > MAX_DISK_BYTES) throw new Error(`"${d.id}" has a bad size`);
    if (typeof d.url !== 'string' || !d.url) throw new Error(`"${d.id}" has no url`);
    return { id: d.id, version: d.version, contract: d.contract, rating: String(d.rating ?? ''), sha256: d.sha256, bytes: d.bytes, url: d.url, page: typeof d.page === 'string' ? d.page : undefined };
  });
  return { format: 1, disks };
}

const b64 = (s: string) => Uint8Array.from(atob(s.trim()), ch => ch.charCodeAt(0));
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
}

/** Does `sig` (base64) sign `data` under any of `keys` (raw 32-byte Ed25519 public keys, base64)? */
export async function verifySignature(data: Uint8Array, sig: string, keys: string[]): Promise<boolean> {
  let signature: Uint8Array;
  try { signature = b64(sig); } catch (_) { return false; }
  for (const k of keys) {
    try {
      const key = await crypto.subtle.importKey('raw', b64(k) as BufferSource, { name: 'Ed25519' }, false, ['verify']);
      if (await crypto.subtle.verify({ name: 'Ed25519' }, key, signature as BufferSource, data as BufferSource)) return true;
    } catch (_) { /* a browser without Ed25519, or a bad key: try the next */ }
  }
  return false;
}

/** Fetch and check a catalogue. With `keys`, the catalogue must carry a signature (index.json.sig beside it) from one of them. */
export async function fetchCatalogue(url: string, opts: { keys?: string[]; fetch?: Fetch } = {}): Promise<Catalogue> {
  const get = opts.fetch ?? fetch;
  const res = await get(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`catalogue: HTTP ${res.status}`);
  const raw = new Uint8Array(await res.arrayBuffer());
  if (opts.keys?.length) {
    const sigRes = await get(`${url}.sig`, { cache: 'no-cache' });
    if (!sigRes.ok) throw new Error(`catalogue signature: HTTP ${sigRes.status}`);
    if (!(await verifySignature(raw, await sigRes.text(), opts.keys))) throw new Error('catalogue signature does not verify');
  }
  return parseCatalogue(JSON.parse(new TextDecoder().decode(raw)));
}

/** The disk file's address: entries give it relative to the catalogue. Pass an absolute catalogue URL (the embed
    bridge resolves it against the page); a bare path is resolved as if from the site's root. */
export function diskUrl(catalogueUrl: string, entry: CatalogueEntry): string {
  const placeholder = 'http://pgd.invalid';
  const u = new URL(entry.url, new URL(catalogueUrl, `${placeholder}/`));
  return u.origin === placeholder ? u.pathname + u.search + u.hash : u.href;
}

/** Download one disk, check it against its catalogue entry, and keep it. Returns what was stored. */
export async function installDisk(catalogueUrl: string, entry: CatalogueEntry, store: DiskStore, opts: { fetch?: Fetch; contract?: number; now?: () => number; accept?: (bytes: Uint8Array) => void } = {}): Promise<InstalledDisk> {
  const contract = opts.contract ?? 1;
  if (entry.contract > contract) throw new Error(`"${entry.id}" needs console contract ${entry.contract}; this console has ${contract}`);
  const res = await (opts.fetch ?? fetch)(diskUrl(catalogueUrl, entry));
  if (!res.ok) throw new Error(`"${entry.id}": HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length !== entry.bytes) throw new Error(`"${entry.id}" is ${bytes.length} bytes; the catalogue says ${entry.bytes}`);
  if ((await sha256Hex(bytes)) !== entry.sha256) throw new Error(`"${entry.id}" does not match its SHA-256`);
  // the host's own check (that the console can read the disk) runs before the stored copy is replaced, so a bad
  // update never takes the place of a version that works
  opts.accept?.(bytes);
  const disk: InstalledDisk = { id: entry.id, version: entry.version, sha256: entry.sha256, catalogue: catalogueUrl, installedAt: (opts.now ?? Date.now)(), bytes };
  await store.put(disk);
  return disk;
}

/** Installed disks the catalogue now has a newer version of. */
export function updatesFor(installed: InstalledDisk[], catalogue: Catalogue, catalogueUrl: string): CatalogueEntry[] {
  const byId = new Map(catalogue.disks.map(d => [d.id, d]));
  return installed.flatMap(i => {
    const e = i.catalogue === catalogueUrl ? byId.get(i.id) : undefined;
    return e && e.version > i.version ? [e] : [];
  });
}

/** A store in memory: for tests, and for hosts with no IndexedDB (nothing survives a reload). */
export function memoryStore(): DiskStore {
  const m = new Map<string, InstalledDisk>();
  return {
    async get(id) { return m.get(id); },
    async put(d) { m.set(d.id, d); },
    async remove(id) { m.delete(id); },
    async list() { return [...m.values()].sort((a, b) => a.id.localeCompare(b.id)); },
  };
}

/** The browser's store: one IndexedDB object store keyed by disk id. Falls back to memory where IndexedDB is missing. */
export function openIdbStore(name = 'pgd-disks'): DiskStore {
  if (typeof indexedDB === 'undefined') return memoryStore();
  const db = new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('disks', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  // settles when the transaction does, not the request: a write whose transaction aborts (quota, a closed
  // database) must not be reported as kept
  const run = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> => db.then(d => new Promise<T>((ok, fail) => {
    const tx = d.transaction('disks', mode);
    const req = f(tx.objectStore('disks'));
    tx.oncomplete = () => ok(req.result as T);
    tx.onabort = () => fail(tx.error ?? req.error ?? new Error('the disk store transaction was aborted'));
    tx.onerror = () => fail(tx.error ?? req.error);
  }));
  return {
    get: id => run<InstalledDisk | undefined>('readonly', s => s.get(id)),
    put: d => run<void>('readwrite', s => s.put(d)).then(() => {}),
    remove: id => run<void>('readwrite', s => s.delete(id)).then(() => {}),
    list: () => run<InstalledDisk[]>('readonly', s => s.getAll()).then(l => l.sort((a, b) => a.id.localeCompare(b.id))),
  };
}
