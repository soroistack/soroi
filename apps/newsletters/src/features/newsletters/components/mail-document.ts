import { POSTAL_ADDRESS } from "~/features/newsletters/placeholders";

const POSTAL_MARK = "data-postal";

const EDITING_STYLE = `
[data-text] { cursor: text; outline: none; border-radius: 2px; transition: box-shadow 150ms ease-out; }
[data-text]:hover { box-shadow: inset 0 0 0 999px color-mix(in srgb, currentColor 7%, transparent), 0 0 0 5px color-mix(in srgb, currentColor 7%, transparent); }
[data-text]:focus { box-shadow: inset 0 0 0 999px color-mix(in srgb, currentColor 13%, transparent), 0 0 0 5px color-mix(in srgb, currentColor 13%, transparent); }
`;

const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

export const mailDocument = (html: string, postalAddress: string) =>
  html.replaceAll(
    POSTAL_ADDRESS,
    () =>
      `<span ${POSTAL_MARK} contenteditable="false">${escapeHtml(postalAddress || "Your postal address")}</span>`,
  );

function wordsOf(text: HTMLElement) {
  const copy = text.cloneNode(true) as HTMLElement;
  for (const address of copy.querySelectorAll(`[${POSTAL_MARK}]`))
    address.replaceWith(POSTAL_ADDRESS);
  return copy.innerHTML;
}

export function openMail(
  mail: Document,
  on: {
    height: (height: number) => void;
    words?: (mark: string, words: string) => void;
  },
) {
  const closing = new AbortController();
  const { signal } = closing;
  const sizes = new ResizeObserver(() =>
    on.height(Math.ceil(mail.documentElement.getBoundingClientRect().height)),
  );
  sizes.observe(mail.documentElement);
  signal.addEventListener("abort", () => sizes.disconnect());
  mail.addEventListener(
    "click",
    (event) => {
      if ((event.target as Element).closest("a")) event.preventDefault();
    },
    { signal },
  );
  if (on.words) {
    const style = mail.createElement("style");
    style.textContent = EDITING_STYLE;
    mail.head.append(style);
    for (const text of mail.querySelectorAll<HTMLElement>("[data-text]"))
      text.contentEditable = "true";
    mail.addEventListener(
      "beforeinput",
      (event) => {
        if (event.inputType === "insertParagraph") {
          event.preventDefault();
          mail.execCommand("insertLineBreak");
        } else if (/^(format|insertFromDrop)/.test(event.inputType))
          event.preventDefault();
      },
      { signal },
    );
    mail.addEventListener(
      "paste",
      (event) => {
        event.preventDefault();
        const words = event.clipboardData?.getData("text/plain") ?? "";
        mail.execCommand("insertText", false, words.replaceAll(/\s+/g, " "));
      },
      { signal },
    );
    mail.addEventListener(
      "input",
      (event) => {
        const text = (event.target as Element).closest<HTMLElement>(
          "[data-text]",
        );
        if (text) on.words?.(text.dataset.text!, wordsOf(text));
      },
      { signal },
    );
  }
  return () => closing.abort();
}
