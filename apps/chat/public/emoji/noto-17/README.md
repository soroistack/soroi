# Noto Emoji 17

Standard emojis in Chat as WebP: static at 64 px, animated at 48 px with every second frame (hover only, so they stay small).

Sources:

- `s/`: static images from [googlefonts/noto-emoji](https://github.com/googlefonts/noto-emoji) `2D/png/72` (its README puts image resources under Apache 2.0, `LICENSE-noto-emoji.txt`). Flags from its `third_party/region-flags` (public domain, `LICENSE-region-flags.txt`).
- `a/`: animated Noto Emoji from Google Fonts (`fonts.gstatic.com/s/e/notoemoji/latest/<code>/512.webp`, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), resized and with every second frame). The list comes from `googlefonts/emoji-metadata`.

The file name is the emoji's code points in hex (4 digits at least) joined with `_`, without U+FE0F. A new Noto version goes into a new folder, because the files are cached as immutable.
