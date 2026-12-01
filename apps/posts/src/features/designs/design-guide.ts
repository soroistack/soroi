import { COPY_LIMITS } from "~/features/copies/copy";
import { FONTS } from "~/features/designs/spec";
import { FORMATS } from "~/features/export/formats";

// One text for both the in-app AI and agents that connect over MCP.
export const DESIGN_GUIDE = `A post is a design spec plus a copy. One spec renders at every export size:
${FORMATS.map((format) => `- ${format.id}: ${format.width}x${format.height}`).join("\n")}

Design spec fields:
- layout: "stack" (text block, button below), "split" (two color panels, text on one), "frame" (inset border, calm), "poster" (huge headline, the rest small), "card" (kicker, two-line headline, one big card with the points or the body, then the cta as a closing line and the footer).
- font: ${Object.entries(FONTS)
  .map(([id, font]) => `"${id}" (${font.label})`)
  .join(
    ", ",
  )}. Fraunces and DM Serif are serifs. Archivo is heavy and tight. Unbounded is wide.
- align: "left" or "center". size: headline size "m", "l" or "xl". uppercase: true or false.
- decor: "none", "circle", "stripes", "grid" or "corner". Decor uses the accent color.
- background, background2 (null for flat), ink (text), accent (button and decor), accentInk (text on the button): #rrggbb.

Design language: a post can have one (in get_post, list_languages). It sets the font and the colors of every design, the card corners, the footer, the voice and rules. Follow its voice and rules. Pick layout, decor, size and uppercase freely; colors and font are replaced by the language's.

Hand edits: a design's optional "adjust" moves, scales or hides one block (kicker, headline, body, cta, card, decor). Keys are "all" or a format id; a format's own edit wins over "all". x and y are in % of the shorter side. People make these in the editor; keep them when you change a design with update_design, unless the user asks otherwise.

Design rules:
- Each design in a round is a clearly different direction: other layout, font and palette.
- Strong contrast. Text colors below 3:1 are replaced with black or white.
- Pick colors that fit the product and its audience. No purple-to-blue gradients, no generic tech blue.
- One accent color, used with care. Flat backgrounds are often stronger than gradients.
- size "xl" only for headlines of up to 4 words.

Copy rules:
- headline: at most ${COPY_LIMITS.headline} characters, best under 40. Concrete benefit, no buzzwords. One line break ("\n") splits it in two; the card layout colors the second line with the accent.
- kicker (optional): a small line above the headline that sets up the joke or the topic.
- points (optional, up to ${COPY_LIMITS.points}): { title, text } for the card layout, e.g. three reasons.
- body: one sentence, at most ${COPY_LIMITS.body} characters. It does not show on the 728x90 banner.
- cta: 1 to 3 words on a button. In the card layout it is the closing sentence. At most ${COPY_LIMITS.cta} characters.
- Write in the language of the brief. Banned words: elevate, seamless, unleash, revolutionize, game-changer.
- Each copy in a set takes another angle: a benefit, a pain, a number, an offer, a question.`;
