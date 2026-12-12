# Changelog

Every release of PGD (called Game Guy up to v0.10.0), and what changed in it. Generated from the commit
subjects, which is why they are worth writing carefully.

## [0.23.1] - 2026-12-12

### Bug Fixes

- **console**: Drop boot sounds queued on a suspended audio context (GAM-142) (#200)

## [0.23.0] - 2026-12-12

### Features

- **console**: Quick boot for framed consoles, straight to the disk (GAM-138) (#194)

## [0.22.0] - 2026-12-12

### Features

- **console**: Install disks from a catalogue and keep them offline (GAM-117) (#171)

## [0.21.0] - 2026-11-21

### Bug Fixes

- **console**: No magnifier or text selection when a control is held (GAM-115) (#168)

### Features

- **rocketx**: Land on a ship at sea from level 4 (GAM-111) (#157)
- **rocketx**: Catch the HAULER booster in the tower's arms (GAM-111) (#159)
- **rocketx**: Fly the CRUISER upper stage, belly-flop and flip (GAM-111) (#160)
- **console**: A STICK / D-PAD switch on the joystick, the D-pad with diagonals (GAM-112) (#162)
- **console**: Let a game name the joystick setting it starts on (GAM-113) (#164)
- **console**: A two-handed desk set, stick left, buttons right, full-width tube (GAM-114) (#166)

## [0.20.0] - 2026-11-16

### Features

- **martian-storm**: Cap the gun stack at three, with a clock on the older guns (GAM-110) (#151)
- **react**: Boot splash and full console branding for embedding apps (GAM-64) (#155)
- **rocketx**: Pick your rocket and controls, with a thruster pad (GAM-111) (#156)

## [0.19.0] - 2026-11-16

### Features

- **react**: Let an embedding app put its own name or logo on the nameplate (#150)

## [0.18.0] - 2026-11-14

### Features

- Add ROCKETX, a booster landing game (#147)

## [0.17.0] - 2026-11-13

### Features

- Add Reef Run, an ocean fish swimming game (#145)

## [0.16.0] - 2026-11-13

### Features

- **react**: Press the set's buttons from the component (GAM-71)

## [0.15.0] - 2026-11-13

### Bug Fixes

- **react**: Refuse bad disk artwork and stale game answers (GAM-64) (#133)

### CI

- Upload the ios app to testflight from ci (GAM-63) (#113)
- Run every mac job on github's standard hosted runners (GAM-70) (#138)

### Documentation

- Add the game developer guide (GAM-65) (#127)
- Match the developer guide to the merged react host (GAM-65) (#132)
- Say what artwork an inserted disk may carry (GAM-65) (#134)

### Features

- **conformance**: Enforce and record portable disks (GAM-33) (#99)
- **native**: Engine core with the index-buffer rasteriser and phosphor palettes (GAM-35) (#115)
- **native**: Bake the silkscreen pixel font for the engine core (GAM-35) (#118)
- **disks**: Package games as pgdisk files with a signed catalogue (GAM-34) (#119)
- **react**: Use the console from other react apps, with custom disks (GAM-64) (#129)
- **ios**: First ios app with the set and a test pattern (GAM-37) (#122)
- **react**: Self-hosted console that apps copy in with pgd-console (GAM-69) (#136)
- **native**: Software synth for the console's sound (GAM-35) (#121)
- **native**: Disk contract shim and command buffer (GAM-36) (#120)
- **native**: Quickjs script host that plays disk files (GAM-36) (#124)

### Refactor

- **console**: Move the loader into a dom-free console program behind platform (GAM-39) (#114)
- **console**: Move scores and name entry into the console program (GAM-39) (#117)
- **console**: Move the mode machine and the game api into the console program (GAM-39) (#123)
- **launcher**: Remove the old disk list (GAM-52) (#139)

## [0.14.1] - 2026-11-11

### Bug Fixes

- Push tags and production as the release app (GAM-62) (#110)

## [0.14.0] - 2026-11-11

### Bug Fixes

- Unstick production promotion after a pr merged into production (GAM-62) (#109)

### Features

- **contract**: Define portable disk contract v1 (GAM-33) (#96)

## [0.13.0] - 2026-11-11

### Bug Fixes

- Point the site's github link at the stealth-factory repo (GAM-61) (#106)

### Features

- **martian-storm**: Stacking guns, bombs, speed-ups and a warp between legs (GAM-60) (#103)

## [0.12.0] - 2026-11-11

### Features

- **martian-storm**: Weapon power-ups, hearts and extra lives (GAM-59) (#100)

## [0.11.0] - 2026-11-11

### Documentation

- Explain a game's buttons, layout and launcher listing (GAM-56) (#91)

### Features

- Rebrand the console as the PGD-01 Portable Gaming Device (GAM-55) (#88)
- Put a PGD plate on the app icons (GAM-58) (#95)

### Miscellaneous

- **skills**: Pull in private skills mac-first rule (GAM-57) (#93)

## [0.10.0] - 2026-11-11

### Features

- **martian-storm**: Bigger craft that never read as shots (GAM-54) (#83)

### Miscellaneous

- **skills**: Pull in latest private skills (GAM-53) (#80)

### Refactor

- Typecheck the whole project under strict typescript (GAM-8) (#49)

## [0.9.0] - 2026-11-10

### Features

- **martian-storm**: Fly a skiff through the dust (GAM-46) (#68)

## [0.8.0] - 2026-11-10

### Documentation

- Document the files every game disk needs (GAM-47) (#66)

### Features

- **launcher**: Add disk genres and captured covers (GAM-49) (#74)
- **launcher**: The cover carousel and flipbook previews (GAM-50, GAM-51) (#78)

### Miscellaneous

- **skills**: Update private skills from upstream (GAM-48) (#69)

## [0.7.0] - 2026-11-09

### Bug Fixes

- **i-invade**: Repair the operating instructions from the weapons section (#44)
- **bricks**: Quicken the bat on a sideways stick (GAM-30) (#45)

### Features

- **i-invade**: Sweep cluster fire and move the console pad (#46)

### Performance

- **ImgBot**: Optimize images (#42)

## [0.6.0] - 2026-11-09

### Bug Fixes

- **layout**: Widen action-button gap and tidy the upright power row (GAM-27) (#39)

### Documentation

- Switch the code licence to PolyForm Noncommercial (GAM-29) (#38)

### Features

- **bricks**: Add the bricks disk (GAM-28) (#40)

## [0.5.0] - 2026-11-09

### Bug Fixes

- **console**: Keep the power knob inside its slot on sideways phones (GAM-26) (#34)

### Features

- Haptics on phones and a settings reset (GAM-5) (#30)
- **i-invade**: Auto-marching fleet, button pad, tank teams with three lives and more weapons (GAM-24) (#31)

## [0.4.0] - 2026-11-09

### Bug Fixes

- **console**: Hold the game when the tab or app is hidden (GAM-20) (#29)

### Features

- **kit**: Add the game kit's play layer (GAM-14) (#15)
- Extra fire buttons that appear only when a game maps them (GAM-7) (#17)
- **console**: Show the release version under the nameplate (#25)

### Refactor

- **i-invade**: Move I Invade onto the game kit, with three bomb bays and the fleet attacking upward (GAM-13) (#21)
- **invader-force**: Run Invader Force on the game kit (GAM-12) (#24)

## [0.3.1] - 2026-11-09

### Bug Fixes

- **stick**: Never leave the joystick stuck when a finger's release is lost (WII-54) (#14)

### Documentation

- Track every change in Linear and land it through a pull request (WII-45) (#13)
- Point AGENTS.md at the Game Guy team and its GAM issue prefix (GAM-21) (#19)

### Tests

- Play every disk from the menu (WII-41) (#16)

## [0.3.0] - 2026-11-09

### Bug Fixes

- Show a real DOS prompt (A:\>) on the boot screen (#8)

### Features

- **invader-force**: Shooting a capsule sets it off (#10)
- Per-app button mapping, with SELECT on the disk menu (#9)

## [0.2.0] - 2026-11-09

### Features

- **invader-force**: Weapon capsules, lightning laser, speed boost, blasts and an atomic bomb (#3)

## [0.1.0] - 2026-11-09

The baseline: everything built before releases were cut, written by hand
rather than generated from the history behind it.

### Features

- **console**: Game Guy 3000 Deluxe, a 1983-style console on a phosphor CRT that cold-boots (BIOS memory test, POST beep, floppy drive) into a disk menu
- **console**: A themed loading screen, synthesised drive sounds and its own load time (never over 5 seconds) for every disk
- **console**: Operating instructions per game in English, Traditional Chinese and Simplified Chinese
- **console**: Phosphor dial, SOUND, GLOW, HOLD and FULL switches, RESET, and offline play once loaded
- **tunnel-raider**: Tunnel Raider, the first disk
- **dino-run**: Dino Run, with its own top-ten table
- **invader-force**: Invader Force, with BOOST as a recharging shield
- **i-invade**: I Invade, the alien shooter played from the fleet's side
- **pages**: A page per game that boots straight into its disk, with its own title, description and share image
