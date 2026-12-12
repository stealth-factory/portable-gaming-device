/* PGD for React: the console in another React app (GAM-64).
   <PGDConsole> shows a PGD deployment in an iframe and drives it through the embed bridge
   (src/console/embed.ts). This file is also the bridge's protocol, so both sides share one set of types. */
import type { CSSProperties, ForwardRefExoticComponent, RefAttributes } from 'react';

/** Instructions languages. */
export type PGDLang = 'en' | 'zh-hant' | 'zh-hans';
/** The phosphor dial's settings (`MODE_ORDER` in src/kit/platform/palettes.ts). */
export type PGDPhosphor = 'greenP1' | 'greenP39' | 'radarP7' | 'amberP3' | 'whiteP4' | 'cga1' | 'cga0' | (string & {});
/** What the console is doing (`S.mode`). */
export type PGDMode = 'off' | 'boot' | 'menu' | 'load' | 'ready' | 'play' | 'dying' | 'clear' | 'paused' | 'entry' | 'over' | (string & {});

/** A set button: FIRE, BOOST, the optional bomb bays (fireL, fireR) and the button pad (pad1 to pad6) that stands in
    for the stick on a game with `controls: 'pad'`. A button a game doesn't map is dark: presses do nothing. */
export type PGDButton = 'fire' | 'boost' | 'fireL' | 'fireR' | 'pad1' | 'pad2' | 'pad3' | 'pad4' | 'pad5' | 'pad6';

/** One disk in the box. */
export interface PGDDisk {
  id: string;
  slug: string;
  title: string;
  genre: string;
  players: number | string;
  /** Inserted by the page (insertDisk or the `disks` prop), not one of the console's own. */
  added: boolean;
}

/** A game an AI harness (or anyone) made, to put in the box. The shapes are a .pgdisk file's (tools/disks/README.md):
    `disk` is disk.js, a plain script defining the global `PGDDisk` (the disk is `PGDDisk.disk`, with at least `id`
    and `drawLoad`; the rest has defaults), and `game` is game.js, a plain script defining `PGDGame` (`PGDGame.create(api)`).
    Or send `pgdisk`, the bytes of a whole .pgdisk file. */
export interface PGDDiskSource {
  /** disk.js source. */
  disk?: string;
  /** game.js source. Leave it out to send the game only when the player loads the disk (see `PGDCustomDisk.game`). */
  game?: string;
  /** A .pgdisk file's bytes, in place of `disk` and `game`. */
  pgdisk?: ArrayBuffer | Uint8Array;
  /** The launcher cover and flipbook, in the generated cover.ts / preview.ts shapes. Optional: without one the
      launcher shows the title on a floppy label. */
  cover?: { w: number; h: number; data: string };
  preview?: { w: number; h: number; fps: number; frames: string[] };
}

/** A disk for the `disks` prop. `game` may be a function: it's called when the player loads the disk from the menu,
    while the drive reads, and its answer (game.js source) is the game. */
export interface PGDCustomDisk extends Omit<PGDDiskSource, 'game'> {
  game?: string | ((id: string) => string | Promise<string>);
}

/** Your own name or logo on the set's nameplate, in place of `PGD · PORTABLE GAMING DEVICE`. The line under it
    (`PGD-01 · GREEN P1`) keeps its phosphor name. The console's name follows the plate everywhere else too: with
    `text` (or, for a logo alone, `alt`) and `model` set, the BIOS banner reads `<MODEL> <TEXT>   BIOS 1.0`, the boot
    starts `<TEXT>-DOS`, the disk menu's header reads `<MODEL> <TEXT> <REST>`, and the cabinet stamp under the tube,
    the burnt-in title and the leaflet use your model code. */
export interface PGDNameplate {
  /** The name, in the plate's bold capitals (up to 24 characters), e.g. `RETROBOX`. */
  text?: string;
  /** More of the name after a dot, like ` · PORTABLE GAMING DEVICE` (up to 48 characters). Hidden on the upright
      phone layout, where the plate is small. */
  rest?: string;
  /** A logo to show instead of the text: an http(s) address, a path on the console's site, or a `data:image/…` URL.
      It is fitted to the plate's height (about 14 px on the desk, 10 px on phones), so a wide, short image works best. */
  image?: string;
  /** The logo's accessible name. Defaults to `text`. */
  alt?: string;
  /** The model code in front of the phosphor name on the line under the plate. Default `PGD-01`. */
  model?: string;
}

/** Your own splash on the tube when the set is switched on (or RESET), in place of PGD's: a name, a logo or both,
    drawn in by the beam with a short chime, for about two seconds before the BIOS lines. FIRE skips it. */
export interface PGDSplash {
  /** The big line, in the tube's 16 px capitals (8 px if it won't fit), e.g. `RETROBOX` (up to 24 characters). */
  text?: string;
  /** A smaller line typed in under it (up to 48 characters). */
  sub?: string;
  /** A logo above the text: an http(s) address, a path on the console's site, or a `data:image/…` URL. It is drawn
      in the tube's four shades by brightness (light parts glow, dark and transparent parts stay dark) and fitted
      within 160 × 64 px. An image on another site must be served with CORS (`Access-Control-Allow-Origin`). */
  image?: string;
  /** Draw a dark-on-light logo the other way round, so its ink glows. */
  invert?: boolean;
}

/** The console's state, sent whenever any of it changes (score, level and lives at most four times a second). */
export interface PGDState {
  power: boolean;
  mode: PGDMode;
  /** The loaded disk's id, or null on the boot screen and the disk menu. */
  game: string | null;
  score: number;
  level: number;
  lives: number;
  lang: PGDLang;
  phosphor: PGDPhosphor;
  sound: boolean;
}

/** Sent once the console has started inside the frame. */
export interface PGDReady {
  /** The console's release (package.json version). */
  version: string;
  /** Changes each time the page in the frame loads (a reload starts with only the console's own disks). */
  session: string;
  disks: PGDDisk[];
  phosphors: PGDPhosphor[];
  langs: PGDLang[];
}

/** An event the console tracks (the same names and fields as its analytics: game_start, game_over, high_score …). */
export type PGDEventData = Record<string, string | number | boolean | null>;

/** Messages from the console to the page. */
export type PGDMessage =
  | { pgd: 1; type: 'ready'; ready: PGDReady }
  | { pgd: 1; type: 'state'; state: PGDState }
  | { pgd: 1; type: 'event'; name: string; data?: PGDEventData }
  /** The answer to a command that carried a `request` number (insert). */
  | { pgd: 1; type: 'reply'; request: number; ok: boolean; error?: string; disk?: PGDDisk }
  /** How tall the page in the frame is, and which layout it picked (desk, phone-portrait, tablet-portrait, console). */
  | { pgd: 1; type: 'size'; height: number; layout: string }
  /** A disk inserted without its game was loaded: send the game with `{ command: 'game', request, game }`. */
  | { pgd: 1; type: 'need'; request: number; id: string }
  /** The answer to an `updates` command: installed disks the catalogue has a newer version of. */
  | { pgd: 1; type: 'updates'; request?: number; ids: string[] };

/** Commands from the page to the console. */
export type PGDCommand =
  /** Ask for the ready message and the state again (the component sends this when it mounts). */
  | { command: 'hello' }
  | { command: 'power'; on?: boolean }
  | { command: 'reset' }
  | { command: 'menu' }
  | { command: 'load'; game: string }
  | { command: 'phosphor'; phosphor: PGDPhosphor }
  | { command: 'lang'; lang: PGDLang }
  | { command: 'sound'; on: boolean }
  | { command: 'pause'; on: boolean }
  /** Put your own name or logo on the nameplate; a string is the name. `null` puts the PGD plate back. A bad image
      address leaves the PGD plate and sends a `nameplate_error` event; so does an image that fails to load, after
      the plate falls back to its text (or PGD without any). */
  | { command: 'nameplate'; nameplate: PGDNameplate | string | null }
  /** The splash a cold boot shows: yours (a string is its text), `null` for PGD's own, or `false` for none. A bad image
      address, or one that fails to load, sends a `splash_error` event and the splash keeps its text (or PGD's). */
  | { command: 'splash'; splash: PGDSplash | string | false | null }
  /** Press a set button. Without `down` it's a tap (pressed and released at once); `down: true` holds it and
      `down: false` releases it. Like a finger on the button, so FIRE on a console screen (the menu, a loading screen,
      the high scores) acts on that screen first. */
  | { command: 'button'; button: PGDButton; down?: boolean }
  /** Put a disk in the box (or replace one inserted earlier with the same id); `boot` loads it at once.
      Only the console's own origin, localhost and the build's PUBLIC_PGD_EMBED_ORIGINS may insert. */
  | { command: 'insert'; disk: PGDDiskSource; boot?: boolean; request?: number }
  /** Install a disk from a catalogue (tools/disks/README.md, format 1): the console downloads its .pgdisk, checks its
      size and SHA-256 against the catalogue, keeps it in IndexedDB so it plays offline, and puts it in the box. It
      comes back on every later load of the console, with or without a connection. With `keys` (raw Ed25519 public
      keys, base64) the catalogue must be signed by one of them; an empty list refuses every catalogue. Installing
      again replaces the kept copy (an update). The disk is kept only if its id, game.js and game factory all read.
      The same origins as `insert` may install, uninstall and ask for updates. Answers like `insert`, after a `disk_installed` event. */
  | { command: 'install'; catalogue: string; id: string; keys?: string[]; boot?: boolean; request?: number }
  /** Forget an installed disk: it stays in the box until the console next loads. */
  | { command: 'uninstall'; id: string; request?: number }
  /** Ask which installed disks from this catalogue have a newer version; answered with an `updates` message. */
  | { command: 'updates'; catalogue: string; keys?: string[]; request?: number }
  /** The answer to a `need` message: the game.js source, or why there isn't one. */
  | { command: 'game'; request: number; game?: string; error?: string };

/** A command as posted to the frame. */
export type PGDCommandMessage = { pgd: 1; type: 'command' } & PGDCommand;

export interface PGDConsoleProps {
  /** Where a PGD build is served, e.g. `https://pgd.example.com` or `/pgd` for a copy under your own site. */
  src: string;
  /** A disk id or slug to boot straight into on the first power-on. Changing it later loads that disk (a warm boot). */
  game?: string;
  /** Switch the set on (true) or off (false). Leave it out to let the player use the POWER switch. */
  power?: boolean;
  lang?: PGDLang;
  phosphor?: PGDPhosphor;
  /** The SOUND switch. */
  sound?: boolean;
  /** HOLD: pause a game in progress (true) or carry on (false). Set to true with no game running, it pauses the next game as it starts. */
  paused?: boolean;
  /** Games to put in the box, beside the console's own. They're on the disk menu like any other; loading one fetches
      its game (calling `game` when it's a function). Sent when the console is ready and again whenever the array changes. */
  disks?: PGDCustomDisk[];
  /** Your own name or logo on the set's nameplate (a string is the name). Leave it out for the PGD plate. */
  nameplate?: PGDNameplate | string | null;
  /** The splash on the tube when the set is switched on: yours (a string is its text), `false` for none. Leave it
      out for PGD's own. */
  splash?: PGDSplash | string | false | null;
  /** Show the page around the set too: the header, the instructions bar and leaflet. Default false: just the set. */
  chrome?: boolean;
  /** `quick` skips the splash and the BIOS on every boot (power-on, RESET, SELECT): the set goes straight to the disk
      being loaded, or the disk menu. The game's own loading screen stays. For previews while a game is being made.
      Default `full`. Changing it reloads the frame. */
  boot?: 'full' | 'quick';
  /** The frame's accessible name. Default "PGD-01 Portable Gaming Device". */
  title?: string;
  className?: string;
  /** The frame's style. Without a `height`, the frame takes the set's height on the desk layout, a 9:16 box
      (at most the screen's height) on the upright phone layout, and a 6:5 box on the others (the upright and sideways
      layouts fill whatever box they're given). */
  style?: CSSProperties;
  onReady?: (ready: PGDReady) => void;
  onStateChange?: (state: PGDState) => void;
  /** Every event the console tracks: `game_load`, `game_start`, `game_over`, `high_score`, `power_on`, `reset` … */
  onEvent?: (name: string, data: PGDEventData | undefined) => void;
  /** A game ended: the disk's id and the final score. */
  onGameOver?: (result: { game: string; score: number }) => void;
  /** An inserted disk failed: `stage` is insert (bad disk.js, not allowed, or a cover or preview that threw), load (bad game.js, or drawLoad or create threw) or run (it threw while playing). */
  onDiskError?: (error: { game: string | null; stage: 'insert' | 'load' | 'run'; message: string }) => void;
  /** The answer to an `updates` command: the installed disks the catalogue has a newer version of, and the command's `request`. */
  onUpdates?: (ids: string[], request: number | undefined) => void;
}

/** Drive the console from code: `const pgd = useRef<PGDConsoleHandle>(null)`. */
export interface PGDConsoleHandle {
  /** Switch on or off; with no argument, flip the switch. */
  power(on?: boolean): void;
  /** RESET: the cold boot, then the disk menu. */
  reset(): void;
  /** SELECT: leave the game for the disk menu (a warm boot). */
  menu(): void;
  /** Press a set button and let go at once: FIRE, BOOST, fireL, fireR or pad1 to pad6. */
  tap(button: PGDButton): void;
  /** Press a set button and hold it, until `release`. */
  press(button: PGDButton): void;
  /** Let go of a button `press` held. */
  release(button: PGDButton): void;
  /** Load a disk by id or slug (switches the set on if it's off). */
  load(game: string): void;
  /** Put a disk in the box; resolves with it once it's there, rejects with the reason it isn't. */
  /** Rejects if the console refuses the disk, reloads before answering, or the component unmounts. */
  insertDisk(disk: PGDCustomDisk, options?: { boot?: boolean }): Promise<PGDDisk>;
  /** Send any bridge command. */
  send(command: PGDCommand): void;
  /** Give the console keyboard focus (the frame needs it for the arrow keys, Space and the rest). */
  focus(): void;
  /** The latest state, or null before the console is ready. */
  readonly state: PGDState | null;
  readonly iframe: HTMLIFrameElement | null;
}

/** The PGD console, in an iframe. Safe to server-render: the frame only talks to the console once it's in the browser. */
export declare const PGDConsole: ForwardRefExoticComponent<PGDConsoleProps & RefAttributes<PGDConsoleHandle>>;

/** The frame's address for a PGD build: `src` plus the embed flags. Exported for apps that make the iframe themselves. */
export declare function embedUrl(src: string, options?: { game?: string; lang?: PGDLang; chrome?: boolean; boot?: 'full' | 'quick' }): string;

/** Whether a posted message is from the PGD bridge. */
export declare function isPGDMessage(data: unknown): data is PGDMessage;
