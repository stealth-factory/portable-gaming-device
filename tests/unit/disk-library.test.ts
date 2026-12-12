/* GAM-117: the web disk drive. Disks installed from a catalogue, checked and kept for offline play. */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { diskUrl, fetchCatalogue, installDisk, memoryStore, parseCatalogue, signatureUrl, updatesFor, verifySignature, type CatalogueEntry } from '../../src/console/disk-library';
import { readSource } from '../../src/console/embed-disks';
// @ts-expect-error: a plain script with no type declarations
import * as pg from '../../tools/disks/pgdisk.mjs';

const DISK_JS = `var PGDDisk = { disk: { id: 'rock-drop', title: 'Rock Drop', drawLoad(api, p) {} } };`;
const GAME_JS = `var PGDGame = { create(api) { return { start() {}, update(dt) {}, draw() {} }; } };`;
const FILE: Buffer = pg.zip({ 'manifest.json': JSON.stringify({ format: 1, id: 'rock-drop', version: 2 }), 'disk.js': DISK_JS, 'game.js': GAME_JS });
const ENTRY: CatalogueEntry = { id: 'rock-drop', version: 2, contract: 1, rating: '4+', sha256: pg.sha256(FILE), bytes: FILE.length, url: '/disks/v1/rock-drop-2.pgdisk' };
const INDEX = Buffer.from(JSON.stringify({ format: 1, disks: [ENTRY] }));
const DEV_KEY = readFileSync(new URL('../../tools/disks/keys/development.pub', import.meta.url), 'utf8').trim();
const SIG: string = pg.signBytes(INDEX, pg.signingKey({}).key);
const CAT = 'https://store.example.com/disks/v1/index.json';

/** A fetch over a little site: path → body. */
function site(files: Record<string, Uint8Array | string>, seen: string[] = []) {
  return async (url: string) => {
    seen.push(url);
    const body = files[new URL(url).pathname];
    return body === undefined ? new Response('nope', { status: 404 }) : new Response(body as BodyInit);
  };
}

describe('parseCatalogue', () => {
  it('reads a format 1 catalogue', () => {
    expect(parseCatalogue(JSON.parse(INDEX.toString())).disks).toEqual([{ ...ENTRY, page: undefined }]);
  });
  it('refuses what is not one', () => {
    expect(() => parseCatalogue({ format: 2, disks: [] })).toThrow(/format 1/);
    expect(() => parseCatalogue({ format: 1, disks: [{ ...ENTRY, id: 'Bad Id' }] })).toThrow(/bad id/);
    expect(() => parseCatalogue({ format: 1, disks: [ENTRY, ENTRY] })).toThrow(/twice/);
    expect(() => parseCatalogue({ format: 1, disks: [{ ...ENTRY, sha256: 'x' }] })).toThrow(/sha256/);
    expect(() => parseCatalogue({ format: 1, disks: [{ ...ENTRY, bytes: 1e9 }] })).toThrow(/size/);
  });
});

describe('signatures', () => {
  it('verifies the development key and rejects a changed catalogue', async () => {
    expect(await verifySignature(INDEX, SIG, [DEV_KEY])).toBe(true);
    expect(await verifySignature(Buffer.from(INDEX.toString().replace('"4+"', '"9+"')), SIG, [DEV_KEY])).toBe(false);
    expect(await verifySignature(INDEX, 'not base64!', [DEV_KEY])).toBe(false);
  });
  it('fetchCatalogue needs index.json.sig when given keys', async () => {
    const fetch = site({ '/disks/v1/index.json': INDEX, '/disks/v1/index.json.sig': SIG });
    expect((await fetchCatalogue(CAT, { keys: [DEV_KEY], fetch })).disks).toHaveLength(1);
    await expect(fetchCatalogue(CAT, { keys: [DEV_KEY], fetch: site({ '/disks/v1/index.json': INDEX }) })).rejects.toThrow(/signature: HTTP 404/);
  });
  it('fails closed on an empty key list', async () => {
    const fetch = site({ '/disks/v1/index.json': INDEX, '/disks/v1/index.json.sig': SIG });
    await expect(fetchCatalogue(CAT, { keys: [], fetch })).rejects.toThrow(/no keys/);
  });
  it('looks for the signature beside the catalogue, keeping its query', async () => {
    expect(signatureUrl(`${CAT}?channel=beta`)).toBe('https://store.example.com/disks/v1/index.json.sig?channel=beta');
    expect(signatureUrl('/disks/v1/index.json?channel=beta')).toBe('/disks/v1/index.json.sig?channel=beta');
    expect(signatureUrl('catalogue/index.json')).toBe('catalogue/index.json.sig');
    const seen: string[] = [];
    const fetch = site({ '/disks/v1/index.json': INDEX, '/disks/v1/index.json.sig': SIG }, seen);
    await fetchCatalogue(`${CAT}?channel=beta`, { keys: [DEV_KEY], fetch });
    expect(seen[1]).toBe('https://store.example.com/disks/v1/index.json.sig?channel=beta');
  });
});

describe('installDisk', () => {
  it('downloads, checks and keeps a disk, which then reads like an inserted one', async () => {
    const store = memoryStore(), seen: string[] = [];
    const kept = await installDisk(CAT, ENTRY, store, { fetch: site({ '/disks/v1/rock-drop-2.pgdisk': FILE }, seen), now: () => 5 });
    expect(seen).toEqual(['https://store.example.com/disks/v1/rock-drop-2.pgdisk']);
    expect(kept).toMatchObject({ id: 'rock-drop', version: 2, catalogue: CAT, installedAt: 5 });
    const back = (await store.get('rock-drop'))!;
    const { disk, game } = readSource({ pgdisk: back.bytes }, 0);
    expect(disk.id).toBe('rock-drop');
    expect(game).toBe(GAME_JS);
  });
  it('refuses a file that does not match the catalogue', async () => {
    const store = memoryStore();
    const tampered = Buffer.from(FILE); tampered[tampered.length - 30] ^= 1;
    await expect(installDisk(CAT, ENTRY, store, { fetch: site({ '/disks/v1/rock-drop-2.pgdisk': tampered }) })).rejects.toThrow(/SHA-256/);
    await expect(installDisk(CAT, ENTRY, store, { fetch: site({ '/disks/v1/rock-drop-2.pgdisk': FILE.subarray(1) }) })).rejects.toThrow(/bytes/);
    await expect(installDisk(CAT, { ...ENTRY, contract: 2 }, store, { fetch: site({}) })).rejects.toThrow(/contract 2/);
    expect(await store.list()).toEqual([]);
  });
  it('stops reading a file that runs past its catalogue size', async () => {
    const store = memoryStore();
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({ pull(c) { pulled++; c.enqueue(new Uint8Array(64 * 1024)); } });
    await expect(installDisk(CAT, ENTRY, store, { fetch: async () => new Response(endless) })).rejects.toThrow(/bigger than the catalogue says/);
    expect(pulled).toBeLessThan(4);
    expect(await store.list()).toEqual([]);
  });
  it('keeps the working copy when the host refuses the new one', async () => {
    const store = memoryStore();
    const old = { id: 'rock-drop', version: 1, sha256: 'x', catalogue: CAT, installedAt: 1, bytes: new Uint8Array([1]) };
    await store.put(old);
    const accept = () => { throw new Error('bad disk.js'); };
    await expect(installDisk(CAT, ENTRY, store, { fetch: site({ '/disks/v1/rock-drop-2.pgdisk': FILE }), accept })).rejects.toThrow(/bad disk/);
    expect(await store.get('rock-drop')).toEqual(old);
  });
});

describe('updatesFor and diskUrl', () => {
  it('finds installed disks with a newer version in the same catalogue', () => {
    const old = { id: 'rock-drop', version: 1, sha256: '', catalogue: CAT, installedAt: 0, bytes: new Uint8Array() };
    const cat = parseCatalogue(JSON.parse(INDEX.toString()));
    expect(updatesFor([old], cat, CAT).map(e => e.id)).toEqual(['rock-drop']);
    expect(updatesFor([{ ...old, version: 2 }], cat, CAT)).toEqual([]);
    expect(updatesFor([old], cat, 'https://other.example.com/index.json')).toEqual([]);
  });
  it('resolves disk files against the catalogue', () => {
    expect(diskUrl(CAT, { ...ENTRY, url: 'rock-drop-2.pgdisk' })).toBe('https://store.example.com/disks/v1/rock-drop-2.pgdisk');
    expect(diskUrl('/pgd/disks/index.json', { ...ENTRY, url: 'a.pgdisk' })).toBe('/pgd/disks/a.pgdisk');
    expect(diskUrl('http://x.example.com/disks/index.json', { ...ENTRY, url: 'g.pgdisk' })).toBe('http://x.example.com/disks/g.pgdisk');
  });
});
