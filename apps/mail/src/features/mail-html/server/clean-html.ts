import type { IOptions } from "sanitize-html";
import sanitizeHtml from "sanitize-html";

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
const WITHOUT_TEXT =
  "script textarea option noscript title template xmp iframe noembed noframes svg math object".split(
    " ",
  );

export function cleanCss(css: string) {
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
  blocked: number;
}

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
    parseStyleAttributes: false,
    nonTextTags: WITHOUT_TEXT,
    transformTags: {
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
  const clean = sanitizeHtml(html.slice(0, MAX_HTML), settings).replace(
    /(<style[^>]*>)([\s\S]*?)(?=<\/style>)/g,
    (_, tag: string, css: string) => tag + cleanCss(css),
  );
  return { html: clean, blocked };
}
