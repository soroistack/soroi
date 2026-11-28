# Brand files

Sources for the icons and the link preview image in `public`. Regenerate after a change:

```sh
cp brand/icon-rounded.svg public/favicon.svg
rsvg-convert -w 180 -h 180 brand/icon-square.svg -o public/apple-touch-icon.png
rsvg-convert -w 192 -h 192 brand/icon-rounded.svg -o public/icon-192.png
rsvg-convert -w 512 -h 512 brand/icon-rounded.svg -o public/icon-512.png
rsvg-convert -w 512 -h 512 brand/icon-maskable.svg -o public/icon-maskable-512.png
```

`public/favicon.ico` holds 16, 32 and 48 px PNGs of `icon-rounded.svg`. `public/og.png` is a 1200x630 screenshot of `og.html` (it loads the fonts from `node_modules`).

The accent is non-photo blue, the colour of the pencil copy editors mark text with.
