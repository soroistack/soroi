import { COPY_LIMITS } from "~/features/copies/copy";
import { FONTS } from "~/features/designs/spec";
import { FORMATS } from "~/features/export/formats";

// One text for both the in-app AI and agents that connect over MCP.
export const DESIGN_GUIDE = `A post is a design spec plus a copy. One spec renders at every export size:
${FORMATS.map((format) => `- ${format.id}: ${format.width}x${format.height}`).join("\n")}

Design spec fields:
- layout: "stack" (text block, button below), "split" (two color panels, text on one), "frame" (inset border, calm), "poster" (huge headline, the rest small).
- font: ${Object.entries(FONTS)
  .map(([id, font]) => `"${id}" (${font.label})`)
  .join(
    ", ",
  )}. Fraunces and DM Serif are serifs. Archivo is heavy and tight. Unbounded is wide.
- align: "left" or "center". size: headline size "m", "l" or "xl". uppercase: true or false.
- decor: "none", "circle", "stripes", "grid" or "corner". Decor uses the accent color.
- background, background2 (null for flat), ink (text), accent (button and decor), accentInk (text on the button): #rrggbb.

Design rules:
- Each design in a round is a clearly different direction: other layout, font and palette.
- Strong contrast. Text colors below 3:1 are replaced with black or white.
- Pick colors that fit the product and its audience. No purple-to-blue gradients, no generic tech blue.
- One accent color, used with care. Flat backgrounds are often stronger than gradients.
- size "xl" only for headlines of up to 4 words.

Copy rules:
- headline: at most ${COPY_LIMITS.headline} characters, best under 40. Concrete benefit, no buzzwords.
- body: one sentence, at most ${COPY_LIMITS.body} characters. It does not show on the 728x90 banner.
- cta: 1 to 3 words, at most ${COPY_LIMITS.cta} characters.
- Write in the language of the brief. Banned words: elevate, seamless, unleash, revolutionize, game-changer.
- Each copy in a set takes another angle: a benefit, a pain, a number, an offer, a question.`;
