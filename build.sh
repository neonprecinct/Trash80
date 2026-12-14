#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
EMSDK="${EMSDK:-/tmp/emsdk}"
if ! command -v emcc >/dev/null 2>&1; then
  if [ -f "$EMSDK/emsdk_env.sh" ]; then
    # shellcheck disable=SC1091
    . "$EMSDK/emsdk_env.sh"
  fi
fi
if ! command -v emcc >/dev/null 2>&1; then
  echo "emsdk is not installed, so emcc is not available." >&2
  echo "It is only needed to rebuild the C core. The site already includes web/dist/trs.js and web/dist/trs.wasm." >&2
  exit 1
fi
cd "$ROOT"
mkdir -p web/dist
emcc -O2 \
  -DSDL2 -DTRS_WEB \
  -I third_party/sdltrs \
  third_party/sdltrs/error.c \
  third_party/sdltrs/main.c \
  third_party/sdltrs/PasteManager.c \
  third_party/sdltrs/trs_cassette.c \
  third_party/sdltrs/trs_clones.c \
  third_party/sdltrs/trs_cmd_rom.c \
  third_party/sdltrs/trs_cp500.c \
  third_party/sdltrs/trs_disk.c \
  third_party/sdltrs/trs_hard.c \
  third_party/sdltrs/trs_imp_exp.c \
  third_party/sdltrs/trs_interrupt.c \
  third_party/sdltrs/trs_io.c \
  third_party/sdltrs/trs_memory.c \
  third_party/sdltrs/trs_mkdisk.c \
  third_party/sdltrs/trs_options.c \
  third_party/sdltrs/trs_printer.c \
  third_party/sdltrs/trs_sdl_gui.c \
  third_party/sdltrs/trs_sdl_interface.c \
  third_party/sdltrs/trs_sdl_keyboard.c \
  third_party/sdltrs/trs_state_save.c \
  third_party/sdltrs/trs_stringy.c \
  third_party/sdltrs/trs_uart.c \
  third_party/sdltrs/z80.c \
  web/src/web_glue.c \
  -s USE_SDL=2 \
  -s INVOKE_RUN=0 \
  -s ALLOW_MEMORY_GROWTH=1 \
  -s MODULARIZE=1 \
  -s EXPORT_NAME=TrsModule \
  -s EXPORTED_RUNTIME_METHODS=ccall,cwrap,FS,HEAPU8,UTF8ToString,stringToUTF8 \
  -s EXPORTED_FUNCTIONS=_trs_web_start,_trs_web_tick,_trs_web_key,_trs_web_hz,_trs_web_frame_ptr,_trs_web_frame_w,_trs_web_frame_h,_trs_web_frame_seq,_trs_web_text,_trs_web_model,_trs_web_fast,_trs_web_m4,_trs_web_turbo,_trs_web_rewind,_trs_web_insert_cassette,_trs_web_insert_disk,_trs_web_reset,_malloc,_free \
  -o web/dist/trs.js
echo "built web/dist/trs.js"
