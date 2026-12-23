import type { IOptions } from "sanitize-html";
import sanitizeHtml from "sanitize-html";

// The first of three walls around an HTML mail. The second is the frame without scripts, the third
// the content security policy of /api/mail-html.

const MAX_HTML = 2_000_000;
const MAX_DEPTH = 200;

const LAYOUT =
  "align bgcolor border cellpadding cellspacing class color colspan dir face height id lang role rowspan size start style title type valign width".split(
    " ",
  );
const TAGS =
  "a abbr address article b bdi bdo blockquote br caption center code col colgroup dd del details div dl dt em font footer h1 h2 h3 h4 h5 h6 header hr i img ins kbd li mark ol p pre q s samp section small span strike strong style sub summary sup table tbody td tfoot th thead time tr tt u ul var wbr".split(
    " ",
  );
// The text inside these goes away with the tag.
const WITHOUT_TEXT =
  "script textarea option noscript title template xmp iframe noembed noframes svg math object".split(
    " ",
  );

/** Takes out what can load something. The policy of the frame blocks what this misses. */
export function cleanCss(css: string) {
  // Comments and escapes can hide a word like "url" from the search below.
  return css
    .replace(/\/\*[\s\S]*?(\*\/|$)/g, "")
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code > 31 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/</g, "")
    .replace(/@(import|charset|namespace)[^;]*;?/gi, "")
    .replace(
      /[a-z-]*(?:url|image|image-set|cross-fade|src|expression)\s*\([^)]*\)?/gi,
      "none",
    )
    .replace(/(?:behavior|-moz-binding)\s*:[^;}]*/gi, "");
}

export interface CleanMail {
  html: string;
  /** Images from the web that were left out. */
  blocked: number;
}

/**
 * Cleans one HTML mail. `inline` gives the data: URL of an image inside the mail (cid:).
 * Images from the web stay out until `remoteImages`.
 */
export function cleanHtml(
  html: string,
  options: {
    remoteImages: boolean;
    inline: (contentId: string) => string | null;
  },
): CleanMail {
  let blocked = 0;

  function imageSource(source: string) {
    if (/^cid:/i.test(source)) return options.inline(source.slice(4));
    // No SVG: it is a document of its own.
    if (/^data:image\/(png|jpe?g|gif|webp);base64,/i.test(source))
      return source;
    const remote = source.replace(/^(?:http:)?\/\//i, "https://");
    if (!/^https:\/\//i.test(remote)) return null;
    if (options.remoteImages) return remote;
    blocked += 1;
    return null;
  }

  const settings: IOptions = {
    allowedTags: TAGS,
    // Says that "style" is allowed on purpose. Its text goes through cleanCss.
    allowVulnerableTags: true,
    allowedAttributes: {
      "*": LAYOUT,
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt"],
      details: ["open"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["https", "data"] },
    allowProtocolRelative: false,
    nestingLimit: MAX_DEPTH,
    // Styles are cleaned as text, so the broken CSS of old mails keeps what works.
    parseStyleAttributes: false,
    nonTextTags: WITHOUT_TEXT,
    transformTags: {
      // Runs for every tag, after the ones below.
      "*": (tagName, attribs) => ({
        tagName,
        attribs: attribs.style
          ? { ...attribs, style: cleanCss(attribs.style) }
          : attribs,
      }),
      a: (tagName, { href = "", ...attribs }) => ({
        tagName,
        attribs: {
          ...attribs,
          // A link without a host would open a page of Mail itself.
          ...(/^\s*(https?:|mailto:|tel:)/i.test(href) ? { href } : {}),
          target: "_blank",
          rel: "noopener noreferrer nofollow",
        },
      }),
      img: (tagName, attribs) => {
        const { src = "", ...rest } = attribs;
        const allowed = imageSource(src.trim());
        return { tagName, attribs: allowed ? { ...rest, src: allowed } : rest };
      },
    },
  };
  // sanitize-html leaves the text of <style> as it is. In its output "<" is always the start of a real tag.
  const clean = sanitizeHtml(html.slice(0, MAX_HTML), settings).replace(
    /(<style[^>]*>)([\s\S]*?)(?=<\/style>)/g,
    (_, tag: string, css: string) => tag + cleanCss(css),
  );
  return { html: clean, blocked };
}
