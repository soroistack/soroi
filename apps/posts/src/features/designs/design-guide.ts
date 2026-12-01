import { COPY_LIMITS } from "~/features/copies/copy";
import { BINDS, COLOR_TOKENS, FONTS } from "~/features/designs/spec";
import { FORMATS } from "~/features/export/formats";

// One text for agents that connect over MCP (get_design_guide).
export const DESIGN_GUIDE = `A design is an open canvas: a background and any elements you place freely. There are no fixed layouts. Make what fits the post and the brand.

Spec:
- name, base (the main size, default "instagram-portrait" 1080x1350), background (color), nodes (back to front), sizes (optional, see below).
- Every node: type, name, x, y, w, h (pixels of the base size), hidden, opacity. Ids are optional when you create; keep them when you change a design.
- text: text, bind, font, weight (100-900), size (px), lineHeight, letterSpacing (em), align (left, center, right), color, line2Color (colors every line after the first), uppercase. Text grows down from y; h is a hint.
- shape: shape ("rect" or "ellipse"), fill (color or null), radius (px or "$radius"), stroke, strokeWidth, fit (true covers the whole canvas in every size).

Colors and fonts:
- A color is "#rrggbb" or a design language token: ${COLOR_TOKENS.map((token) => `$${token}`).join(", ")}. Use tokens when the post has a design language, so the design follows the brand.
- Fonts: ${Object.entries(FONTS)
  .map(([id, font]) => `"${id}" (${font.label})`)
  .join(", ")}, or "$headline" and "$body" for the language's fonts.

Text from the copy:
- bind takes the text from the picked copy, the post or the language: ${BINDS.join(", ")}. The element's own text shows when the bound field is empty. Bind headline, body and the button text, so every copy works on the design.

Sizes:
${FORMATS.map((format) => `- ${format.id}: ${format.width}x${format.height}`).join("\n")}
- Sizes without an entry in "sizes" are laid out from the base size automatically: scaled to fit and centered. That is fine for similar shapes and poor for very different ones (story, 1200x628, 728x90).
- To lay out a size, set sizes[formatId] to a frame for every element: { x, y, w, h, size (text px), hidden }, in that size's pixels.

Post types:
- A brand may have post types (list_post_types): recurring kinds of post. Start from one when it fits, or design freely.

Design rules:
- Each design in a round is a clearly different direction.
- Strong contrast between text and what is behind it.
- Pick colors that fit the product and its audience. No purple-to-blue gradients, no generic tech blue.
- Keep a clear order: one main headline, one call to action.

Copy rules:
- headline: at most ${COPY_LIMITS.headline} characters, best under 40. A line break ("\\n") splits it in two, for line2Color.
- kicker (optional): a small line above the headline.
- body: one sentence, at most ${COPY_LIMITS.body} characters.
- cta: a button text of 1 to 3 words, or a short closing sentence. At most ${COPY_LIMITS.cta} characters.
- points (optional, up to ${COPY_LIMITS.points}): { title, text }, for point1 to point3 binds.
- Write in the language of the brief. Banned words: elevate, seamless, unleash, revolutionize, game-changer.
- Each copy in a set takes another angle: a benefit, a pain, a number, an offer, a question.`;
