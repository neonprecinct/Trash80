# Trash80

**Live:** https://neonprecinct.github.io/Trash80/

Trash80 is a static TRS-80 Model I emulator that runs in the browser. It plays Avalon Hill's North Atlantic Convoy Raider (1980). The screen is drawn with WebGL on a photo-based CRT monitor.

The emulator core is [sdltrs](https://gitlab.com/jengun/sdltrs) 1.2.35, compiled to WebAssembly (`dist/trs.js` and `dist/trs.wasm`). sdltrs is based on Tim Mann's [xtrs](https://www.tim-mann.org/xtrs).

## Screenshots

The monitor fitted to the window:

![Monitor fitted to the window](docs/screenshots/fit-window.png)

North Atlantic Convoy Raider after CLOAD and RUN:

![North Atlantic Convoy Raider running](docs/screenshots/convoy-raider.png)

The Adjust drawer, with H-POS, V-POS, and CURVE:

![Adjust drawer open](docs/screenshots/adjust-drawer.png)

## Run it locally

From this directory:

```sh
python3 serve.py
```

Then open http://127.0.0.1:8765/.

You can also open `index.html` directly. If the browser blocks the emulator on a `file://` URL, the page says so — use `python3 serve.py` instead.

Power on a Model I, press Enter at `MEMORY SIZE?`, mount the Convoy tape, type `CLOAD`, then `RUN`.

## License

The emulator core (`dist/trs.js` and `dist/trs.wasm`, built by `build.sh`) is [sdltrs](https://gitlab.com/jengun/sdltrs) 1.2.35. sdltrs is BSD 2-Clause, Copyright (C) 2006-2011, Mark Grebe and Copyright (C) 2018-2026, Jens Guenther. It is derived from [xtrs](https://www.tim-mann.org/xtrs) by Timothy P. Mann, Copyright (c) 1996-2020, which includes earlier work Copyright (C) 1992 Clarendon Hill Software. Those upstream texts are copied verbatim in [LICENSE](LICENSE), from sdltrs tag 1.2.35 (`LICENSE` and `xtrs.LICENSE`).

[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES) has the other notices that apply to this build: SDL2, which `build.sh` links with Emscripten's `-s USE_SDL=2`; the Emscripten runtime that produced `dist/trs.js`; and the comments sdltrs ships above three small ROM images inside `src/trs_cmd_rom.c`. zlib is not linked, so there is no zlib notice.

`app.js`, `crt.js`, `style.css`, `index.html`, `src/web_glue.c`, `serve.py`, and `build.sh` are Copyright (c) 2026 neonprecinct, under the same BSD 2-Clause License.

North Atlantic Convoy Raider is © Avalon Hill. The TRS-80 ROMs are © Tandy/Microsoft. Both remain with their respective owners.

Those ROMs and the Convoy cassette are not in this repository. They are not stored in `dist/trs.js`, `dist/trs.wasm`, `plate-data.js`, or any other file. `plate-data.js` is a photograph of a Model I monitor, inlined as a PNG. The page fetches the ROM and the cassette when you power on and mount the tape, or you can drop a `.rom`, `.cas`, or `.dsk` onto the page.

`dist/trs.wasm` does include three small ROM images that are part of sdltrs itself: a placeholder fake ROM, Peter W. Cervasio's free Model 4P boot ROM (Copyright 1999), and an Exatron Stringy Floppy ROM that sdltrs describes as believed to be in the public domain. Those are not Tandy/Microsoft system ROMs, and they are not the Convoy tape.
