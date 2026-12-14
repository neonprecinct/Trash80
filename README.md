# Trash80

Trash80 is a static TRS-80 Model I emulator that runs in the browser. It plays Avalon Hill's North Atlantic Convoy Raider (1980). The screen is drawn with WebGL on a photo-based CRT monitor.

The emulator core is [sdltrs](https://gitlab.com/jengun/sdltrs), compiled to WebAssembly (`dist/trs.js` and `dist/trs.wasm`).

## Run it locally

From this directory:

```sh
python3 serve.py
```

Then open http://127.0.0.1:8765/.

You can also open `index.html` directly. If the browser blocks the emulator on a `file://` URL, the page says so — use `python3 serve.py` instead.

The Level II ROM and the Convoy cassette are not included. After the emulator is ready, use **Open a file…** or drop a `.rom`, `.cas`, or `.dsk` onto the page.
