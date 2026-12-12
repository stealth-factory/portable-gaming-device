/* The embed bridge (GAM-64): lets a page that shows the console in an iframe drive it, hear what it does, and put
   its own disks in the box (games an AI harness makes).
   Opted into with `?embed` in the frame's address (`?embed=page` keeps the header and the leaflet; plain `?embed`
   shows just the set). `?disk=<id or slug>` boots straight into that disk on the first power-on, and `?boot=quick`
   skips the splash and the BIOS on every boot (the game's own loading screen stays).
   The protocol's types are in react/index.d.ts, shared with the <PGDConsole> component.
   Messages go only to the page around the frame: to the origin in `?origin=`, else the referrer's; commands are
   taken only from that window and origin. Inserting a disk runs its code on this site, so only the same origin,
   localhost and the origins in PUBLIC_PGD_EMBED_ORIGINS (set when the site is built) may do it. */
import type { PGDCommand, PGDMessage, PGDState, PGDLang, PGDPhosphor, PGDDisk, PGDEventData } from '../../react/index';
import type { CreateGame, GameDisk } from '../games/types';
import { DISKS, addDisk, isAdded, isBuiltIn } from '../games/registry';
import { VERSION } from '../components/site';
import { S, game, tvOn, powerOn, powerOff, setMode, modeKey, MODE_ORDER, MODES, applyLang, lang, LANGS, toggleMute, muted, togglePause, ensureAudio, onTrack, forgetRuntime, menuFire } from './core';
import { press, release, clearQueued } from './buttons';
import { mergeStrings } from './i18n';
import { startConsole, pressSelect, forgetUnreachable } from './program/loader';
import { readSource, gameFromScript, guard, mayInsert, type DiskSource } from './embed-disks';
import { fetchCatalogue, installDisk, openIdbStore, updatesFor } from './disk-library';
import { readPlate, applyPlate } from './nameplate';
import { readSplash, splashWithoutImage } from './splash-config';
import { applySplash } from './web/splash-logo';

const params = new URLSearchParams(location.search);
const root = document.documentElement;

/** A set button from the page, through the same slot a finger or key presses: a tap (down undefined, released after a
    moment), a hold (down true) or a release (down false). FIRE acts on the console's own screens first, as its key does. */
function setButton(id: string, down?: boolean){
  if (down === false) { release(id); return; }
  if (id === 'fire' && menuFire()) return;
  if (!press(id)) return;   // unknown, dark or unmapped: nothing happens, as with a finger on a dark button
  if (S.mode !== 'play' && id !== 'fire') clearQueued(id);
  if (down === undefined) setTimeout(() => release(id), 80);
}

/** A disk by id or slug. */
const findDisk = (key: string) => DISKS.find(d => d.id === key || d.slug === key);

function originOf(url: string | null){
  if (!url) return null;
  try { const o = new URL(url).origin; return o === 'null' ? null : o; } catch (_) { return null; }
}
const message = (err: unknown) => String((err as Error)?.message ?? err).slice(0, 300);

function stateNow(): PGDState {
  return {
    power: tvOn, mode: S.mode,
    game: ['boot', 'menu', 'off'].includes(S.mode) ? null : game.id,
    score: S.score || 0, level: S.level || 0, lives: S.lives || 0,
    lang: lang as PGDLang, phosphor: modeKey as PGDPhosphor, sound: !muted,
  };
}

const about = (d: GameDisk): PGDDisk => ({ id: d.id, slug: d.slug, title: d.title, genre: d.genre, players: d.players, added: isAdded(d.id) });

/** Load a disk through the boot, like a game's own page: switch on (or warm-boot) and go straight to it. */
function loadDisk(key: string){
  const d = findDisk(key); if (!d) return false;
  root.dataset.autoload = d.id; S.autoDone = false;
  if (tvOn) startConsole('warm'); else powerOn();
  return true;
}

const embed = params.get('embed');
if (embed !== null) {
  root.dataset.embed = embed === 'page' ? 'page' : 'set';
  // a disk the page will insert may not be in the box yet: keep the name, the boot looks for it when it ends
  const disk = params.get('disk');
  if (disk) root.dataset.autoload = findDisk(disk)?.id ?? disk;
  // `?boot=quick`: no splash or BIOS on any boot, straight to the disk (or the menu); for app previews while making a game
  if (params.get('boot') === 'quick') root.dataset.boot = 'quick';
}

if (embed !== null && window.parent !== window) {
  const target = originOf(params.get('origin')) || originOf(document.referrer) || '*';
  const allowList = String((import.meta.env as Record<string, unknown>).PUBLIC_PGD_EMBED_ORIGINS ?? '');
  let key = '', live = '', liveAt = 0;   // the last state sent (see watch below)
  const post = (m: PGDMessage) => { try { window.parent.postMessage(m, target); } catch (_) {} };
  const event = (name: string, data?: PGDEventData) => post({ pgd: 1, type: 'event', name, data });
  const reply = (request: number | undefined, ok: boolean, more: { error?: string; disk?: PGDDisk } = {}) => {
    if (typeof request === 'number') post({ pgd: 1, type: 'reply', request, ok, ...more });
  };
  const session = Math.random().toString(36).slice(2);   // this page load: a new one means a fresh console with only its own disks
  const sayReady = () => post({ pgd: 1, type: 'ready', ready: {
    version: VERSION, session,
    disks: DISKS.map(about),
    phosphors: MODE_ORDER as PGDPhosphor[],
    langs: LANGS as PGDLang[],
  } });

  /* ---- disks from the page ---- */
  // a game the page supplies only when its disk is loaded: the request number, and what to do with the answer
  let asked = 0;
  const waiting = new Map<number, { ok: (code: string) => void; fail: (err: Error) => void }>();
  const askForGame = (id: string) => new Promise<string>((ok, fail) => {
    const request = ++asked;
    waiting.set(request, { ok, fail });
    post({ pgd: 1, type: 'need', request, id });
    setTimeout(() => { if (waiting.delete(request)) fail(new Error('the page sent no game in time')); }, 20000);
  });
  const crashed = (id: string) => (err: unknown) => {
    forgetRuntime(id);
    event('disk_error', { game: id, error: `run: ${message(err)}` });
    // out of the frame that threw, then back to the disk menu
    setTimeout(() => { if (tvOn) startConsole('warm'); }, 0);
  };
  const refuse = (id: string | null, request: number | undefined, error: string) => {
    event('disk_error', { game: id, error: `insert: ${error}` }); reply(request, false, { error });
  };

  /** Wrap the disk's own drawing (the loading screen, the cover and the preview) so a throw is reported, not fatal. */
  function guardDrawing(disk: GameDisk){
    const id = disk.id;
    const drawLoad = disk.drawLoad;
    let loadFailed = false;
    disk.drawLoad = function(this: GameDisk, ...a: Parameters<GameDisk['drawLoad']>){
      if (loadFailed) return;
      try { drawLoad.apply(this, a); }
      catch (err) { loadFailed = true; event('disk_error', { game: id, error: `load: drawLoad: ${message(err)}` }); setTimeout(() => { if (tvOn) startConsole('warm'); }, 0); }
    };
    for (const k of ['drawCover', 'drawPreview'] as const) {
      const f = disk[k]; if (typeof f !== 'function') continue;
      disk[k] = function(this: GameDisk, ...a: Parameters<NonNullable<GameDisk[typeof k]>>){
        try { (f as (...x: unknown[]) => void).apply(this, a); }
        catch (err) { disk[k] = undefined; event('disk_error', { game: id, error: `insert: ${k}: ${message(err)}` }); }   // the launcher falls back
      };
    }
  }

  // `expect`: the id a kept disk was installed under, checked again each time its disk.js is read
  function insert(src: DiskSource, boot: boolean | undefined, request: number | undefined, expect?: string){
    let disk: GameDisk, code: string | null;
    try { ({ disk, game: code } = readSource(src, 1000 + DISKS.length)); } catch (err) { refuse(expect ?? null, request, message(err)); return; }
    const id = disk.id;
    if (expect !== undefined && id !== expect) { refuse(expect, request, `the kept disk file is now "${id}", not "${expect}"`); return; }
    guardDrawing(disk);
    const loadError = (err: unknown) => event('disk_error', { game: id, error: `load: ${message(err)}` });
    const load = async (): Promise<CreateGame> => {
      let create: CreateGame;
      try { create = gameFromScript(code ?? await askForGame(id)); } catch (err) { loadError(err); throw err; }
      return api => {
        try { return guard(create(api), crashed(id)); } catch (err) { loadError(err); throw err; }
      };
    };
    // replacing the disk that is in the drive (loading or playing): stop it, so its old code doesn't carry on
    const inDrive = game.id === id && !['off', 'boot', 'menu'].includes(S.mode);
    try { addDisk(disk, load); } catch (err) { refuse(id, request, message(err)); return; }
    mergeStrings(disk.strings);
    forgetRuntime(id);
    forgetUnreachable(id);
    event('disk_inserted', { game: id, version: disk.version });
    reply(request, true, { disk: about(disk) });
    if (!restoring) sayReady();
    if (boot) loadDisk(id);
    else if (inDrive && tvOn) startConsole('warm');
  }

  /* ---- the disk library (GAM-117): disks installed from a catalogue, kept in IndexedDB for offline play ---- */
  const library = openIdbStore();
  // a relative catalogue is relative to this page (a self-hosted console under /pgd/ has its own base), so the
  // catalogue, its disk files and the address kept for update checks all agree
  const absolute = (url: string) => new URL(url, document.baseURI).href;
  // bumped by uninstall, so an install still downloading when its disk is removed doesn't put it back
  const removals = new Map<string, number>();
  async function install(c: Extract<PGDCommand, { command: 'install' }>){
    const started = removals.get(c.id) ?? 0;
    try {
      const url = absolute(c.catalogue);
      const cat = await fetchCatalogue(url, { keys: c.keys });
      const entry = cat.disks.find(d => d.id === c.id);
      if (!entry) throw new Error(`the catalogue has no disk "${c.id}"`);
      const kept = await installDisk(url, entry, library, {
        // everything the box will ask of the disk, checked before it is kept: an installed disk has to play offline
        accept: bytes => {
          if ((removals.get(c.id) ?? 0) !== started) throw new Error(`"${c.id}" was uninstalled while it downloaded`);
          const { disk, game: code } = readSource({ pgdisk: bytes }, 1000 + DISKS.length);
          if (disk.id !== entry.id) throw new Error(`the disk file is "${disk.id}", not "${entry.id}"`);
          if (isBuiltIn(disk.id)) throw new Error(`"${disk.id}" is a built-in disk`);
          if (code === null) throw new Error(`"${disk.id}" has no game.js, so it can't play offline`);
          gameFromScript(code);
        },
      });
      event('disk_installed', { game: kept.id, version: kept.version });
      insert({ pgdisk: kept.bytes }, c.boot, c.request, kept.id);
    } catch (err) { refuse(c.id ?? null, c.request, message(err)); }
  }
  async function uninstall(id: string, request: number | undefined){
    removals.set(id, (removals.get(id) ?? 0) + 1);
    try { await library.remove(id); event('disk_removed', { game: id }); reply(request, true); }
    catch (err) { reply(request, false, { error: message(err) }); }
  }
  async function checkUpdates(catalogue: string, keys: string[] | undefined, request: number | undefined){
    try {
      const url = absolute(catalogue);
      const cat = await fetchCatalogue(url, { keys });
      const ids = updatesFor(await library.list(), cat, url).map(e => e.id);
      post({ pgd: 1, type: 'updates', request, ids });
    } catch (err) { reply(request, false, { error: message(err) }); }
  }
  // put every installed disk back in the box: they play with no connection. Until that is done the console doesn't say
  // it is ready and holds the page's commands, so a `load` of an installed disk sent from onReady finds it
  let restoring = true;
  const restored = library.list()
    .then(kept => { for (const d of kept) insert({ pgdisk: d.bytes }, false, undefined, d.id); })
    .catch(() => {})
    .then(() => { restoring = false; });

  /* HOLD from the page: applied now if a game is running, otherwise when the next one starts (once: the player can still
     press HOLD themselves after that) */
  let wantPause: boolean | null = null;
  const PAUSABLE = ['ready', 'play', 'dying', 'clear'];
  function applyPause(){
    if (wantPause === null) return;
    if (wantPause && PAUSABLE.includes(S.mode)) { togglePause(true); wantPause = null; }
    else if (!wantPause) { if (S.mode === 'paused') togglePause(); wantPause = null; }
  }

  function run(c: PGDCommand, from: string){
    switch (c.command) {
      case 'hello': sayReady(); key = ''; break;
      case 'power': { const on = c.on ?? !tvOn; if (on && !tvOn) { ensureAudio(); powerOn(); } else if (!on && tvOn) powerOff(); break; }
      case 'reset': if (tvOn) startConsole('cold'); break;
      case 'menu': pressSelect(); break;
      case 'button': if (typeof c.button === 'string') setButton(c.button, c.down); break;
      case 'load': if (typeof c.game === 'string' && !loadDisk(c.game)) event('disk_error', { game: c.game, error: 'load: no such disk' }); break;
      case 'phosphor': if (MODES[c.phosphor] && c.phosphor !== modeKey) setMode(c.phosphor); break;
      case 'lang': if (LANGS.includes(c.lang) && c.lang !== lang) applyLang(c.lang, false); break;
      case 'sound': if (c.on === muted) toggleMute(); break;
      case 'pause': wantPause = !!c.on; applyPause(); break;
      case 'nameplate':
        try { applyPlate(readPlate(c.nameplate), document, error => event('nameplate_error', { error })); }
        catch (err) { applyPlate(readPlate(null)); event('nameplate_error', { error: message(err) }); }
        break;
      case 'splash':
        try { applySplash(readSplash(c.splash), error => event('splash_error', { error })); }
        catch (err) { applySplash(splashWithoutImage(c.splash)); event('splash_error', { error: message(err) }); }
        break;
      case 'insert':
        if (!mayInsert(from, location.origin, allowList)) refuse(null, c.request, `${from} may not insert disks (add it to PUBLIC_PGD_EMBED_ORIGINS)`);
        else insert(c.disk as DiskSource, c.boot, c.request);
        break;
      case 'install':
        if (!mayInsert(from, location.origin, allowList)) refuse(c.id ?? null, c.request, `${from} may not install disks (add it to PUBLIC_PGD_EMBED_ORIGINS)`);
        else void install(c);
        break;
      case 'uninstall':
        if (!mayInsert(from, location.origin, allowList)) reply(c.request, false, { error: `${from} may not remove disks` });
        else void uninstall(c.id, c.request);
        break;
      case 'updates':
        if (!mayInsert(from, location.origin, allowList)) reply(c.request, false, { error: `${from} may not check installed disks` });
        else if (typeof c.catalogue === 'string') void checkUpdates(c.catalogue, c.keys, c.request);
        break;
      case 'game': {
        const w = waiting.get(c.request); if (!w) break;
        waiting.delete(c.request);
        if (typeof c.game === 'string') w.ok(c.game); else w.fail(new Error(c.error || 'the page sent no game'));
        break;
      }
    }
  }

  addEventListener('message', (e: MessageEvent) => {
    if (e.source !== window.parent || (target !== '*' && e.origin !== target)) return;
    const m = e.data;
    if (!m || m.pgd !== 1 || m.type !== 'command' || typeof m.command !== 'string') return;
    if (restoring) restored.then(() => run(m as PGDCommand, e.origin));
    else run(m as PGDCommand, e.origin);
  });

  onTrack((name, data) => event(name, data));

  // state: at once when power, mode, disk, language, phosphor or sound change; score, level and lives at most 4 times a second
  const watch = (now: number) => {
    if (wantPause) applyPause();
    const s = stateNow();
    const k = [s.power, s.mode, s.game, s.lang, s.phosphor, s.sound].join('|'), l = [s.score, s.level, s.lives].join('|');
    if (k !== key || (l !== live && now - liveAt >= 250)) { key = k; live = l; liveAt = now; post({ pgd: 1, type: 'state', state: s }); }
    requestAnimationFrame(watch);
  };

  // the set's height on desk layouts, so the page can size the frame to fit it (upright layouts fill the frame instead)
  let sent = '';
  const size = () => {
    const wrap = document.querySelector<HTMLElement>('.wrap');
    const layout = root.getAttribute('data-layout') || 'desk', height = Math.ceil(wrap ? wrap.getBoundingClientRect().height : root.scrollHeight), k = `${layout}|${height}`;
    if (k !== sent) { sent = k; post({ pgd: 1, type: 'size', height, layout }); }
  };
  const ro = new ResizeObserver(size);
  ro.observe(document.body);
  const wrapEl = document.querySelector('.wrap'); if (wrapEl) ro.observe(wrapEl);
  new MutationObserver(size).observe(root, { attributes: true, attributeFilter: ['data-layout'] });

  restored.then(sayReady);
  size();
  requestAnimationFrame(watch);
}
