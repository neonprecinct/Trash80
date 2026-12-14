#include <SDL.h>
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <emscripten.h>

#include "trs.h"
#include "trs_cassette.h"
#include "trs_disk.h"
#include "trs_sdl_keyboard.h"
#include "z80.h"

/* Set by the page for the duration of one z80_run. trs_timer_sync yields. */
int trs_web_yield;

extern int timer_hz;
extern int trs_web_copy_screen(char *dst, int cap);
extern int trs_web_cols(void);
extern int trs_web_rows(void);

#define KEYQ 128
static int keyq[KEYQ];
static int key_head;
static int key_tail;

static int started;

static uint8_t *frame_rgba;
static int frame_cap;
static int frame_w;
static int frame_h;
static int frame_seq;

static char screen_text[80 * 25 + 8];

void trs_android_poll(void)
{
  while (key_head != key_tail) {
    int value = keyq[key_head];
    key_head = (key_head + 1) % KEYQ;
    trs_xlate_keysym(value);
  }
}

void trs_android_publish_frame(SDL_Surface *surface)
{
  int w, h, x, y, nbytes;
  const SDL_PixelFormat *fmt;

  if (!surface || !surface->pixels)
    return;
  w = surface->w;
  h = surface->h;
  if (w < 2 || h < 2 || w > 2048 || h > 2048)
    return;
  nbytes = w * h * 4;
  if (frame_cap < nbytes) {
    uint8_t *grown = (uint8_t *)realloc(frame_rgba, (size_t)nbytes);
    if (!grown)
      return;
    frame_rgba = grown;
    frame_cap = nbytes;
  }
  fmt = surface->format;
  if (SDL_MUSTLOCK(surface))
    SDL_LockSurface(surface);
  for (y = 0; y < h; y++) {
    const uint8_t *row = (const uint8_t *)surface->pixels + y * surface->pitch;
    uint8_t *dst = frame_rgba + y * w * 4;
    if (fmt->BytesPerPixel == 4) {
      const uint32_t *src = (const uint32_t *)row;
      for (x = 0; x < w; x++) {
        uint8_t r, g, b;
        SDL_GetRGB(src[x], fmt, &r, &g, &b);
        dst[x * 4 + 0] = r;
        dst[x * 4 + 1] = g;
        dst[x * 4 + 2] = b;
        dst[x * 4 + 3] = 255;
      }
    } else {
      memset(dst, 0, (size_t)w * 4);
    }
  }
  if (SDL_MUSTLOCK(surface))
    SDL_UnlockSurface(surface);
  frame_w = w;
  frame_h = h;
  frame_seq++;
}

static void enqueue_key(int value)
{
  keyq[key_tail] = value;
  key_tail = (key_tail + 1) % KEYQ;
  if (key_tail == key_head)
    key_head = (key_head + 1) % KEYQ;
}

EMSCRIPTEN_KEEPALIVE
void trs_web_key(int keysym, int down)
{
  if (down)
    enqueue_key(keysym & 0xffff);
  else
    enqueue_key((keysym & 0xffff) | 0x10000);
}

EMSCRIPTEN_KEEPALIVE
void trs_web_fast(int on)
{
  trs_fast_cassette = on ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE
void trs_web_m4(int kilobytes)
{
  trs_m4_128k = kilobytes >= 128 ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE
void trs_web_turbo(int on)
{
  trs_timer_mode(on ? 1 : 0);
}

EMSCRIPTEN_KEEPALIVE
void trs_web_rewind(void)
{
  trs_fast_cass_rewind();
  trs_set_cassette_position(0);
}

EMSCRIPTEN_KEEPALIVE
void trs_web_insert_cassette(const char *path)
{
  trs_fast_cass_rewind();
  trs_cassette_insert(path ? path : "");
}

EMSCRIPTEN_KEEPALIVE
void trs_web_insert_disk(int drive, const char *path)
{
  if (drive < 0 || drive > 7)
    return;
  trs_disk_insert(drive, path ? path : "");
}

EMSCRIPTEN_KEEPALIVE
void trs_web_reset(void)
{
  trs_reset(1);
}

EMSCRIPTEN_KEEPALIVE
int trs_web_start(const char *cmdline)
{
  char storage[1200];
  char *argv[48];
  int argc = 0;
  char *tok;

  if (!cmdline)
    cmdline = "";
  snprintf(storage, sizeof(storage), "trs %s", cmdline);
  tok = strtok(storage, " \t");
  while (tok && argc < 47) {
    argv[argc++] = tok;
    tok = strtok(NULL, " \t");
  }
  argv[argc] = NULL;
  if (argc < 1)
    return -1;
  trs_parse_command_line(argc, argv);
  if (!started) {
    trs_sdl_init();
    started = 1;
  }
  trs_reset(1);
  return trs_model;
}

EMSCRIPTEN_KEEPALIVE
void trs_web_tick(void)
{
  trs_web_yield = 1;
  z80_run(1);
  trs_web_yield = 0;
}

EMSCRIPTEN_KEEPALIVE
int trs_web_hz(void)
{
  return timer_hz > 0 ? timer_hz : 40;
}

EMSCRIPTEN_KEEPALIVE
uint8_t *trs_web_frame_ptr(void)
{
  return frame_rgba;
}

EMSCRIPTEN_KEEPALIVE
int trs_web_frame_w(void) { return frame_w; }

EMSCRIPTEN_KEEPALIVE
int trs_web_frame_h(void) { return frame_h; }

EMSCRIPTEN_KEEPALIVE
int trs_web_frame_seq(void) { return frame_seq; }

EMSCRIPTEN_KEEPALIVE
const char *trs_web_text(void)
{
  trs_web_copy_screen(screen_text, (int)sizeof(screen_text));
  return screen_text;
}

EMSCRIPTEN_KEEPALIVE
int trs_web_model(void) { return trs_model; }
