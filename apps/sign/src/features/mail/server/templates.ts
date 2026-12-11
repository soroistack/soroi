// The e-mails of Sign. User-written text (names, titles) is escaped and stays out of subjects
// where it could look like Soroi's own words.

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function layout(
  title: string,
  lines: string[],
  button?: { label: string; url: string },
) {
  const html = [
    `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#111">`,
    `<h1 style="font-size:20px;margin:0 0 16px">${escape(title)}</h1>`,
    ...lines.map(
      (line) =>
        `<p style="line-height:1.5;margin:0 0 12px">${escape(line)}</p>`,
    ),
    button
      ? `<p style="margin:24px 0"><a href="${escape(button.url)}" style="background:#111;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escape(button.label)}</a></p><p style="font-size:12px;color:#666;word-break:break-all">${escape(button.url)}</p>`
      : "",
    `</div>`,
  ].join("");
  const text = [
    title,
    "",
    ...lines,
    ...(button ? ["", `${button.label}: ${button.url}`] : []),
  ].join("\n");
  return { subject: title, html, text };
}

export function inviteEmail(input: {
  from: string;
  title: string;
  url: string;
}) {
  return layout(
    "You are asked to sign a document",
    [
      `${input.from} asks you to sign "${input.title}".`,
      "Open the link to read it and sign with Smart-ID or with a code sent to this e-mail.",
    ],
    { label: "Open the document", url: input.url },
  );
}

export function codeEmail(input: { code: string; title: string }) {
  return layout(`Your signing code is ${input.code}`, [
    `Type this code on the page to sign "${input.title}".`,
    "The code works for 10 minutes. If you did not ask for it, ignore this e-mail.",
  ]);
}

export function signedEmail(input: {
  title: string;
  names: string[];
  url: string;
  attached: boolean;
}) {
  return layout(
    "A document you signed is complete",
    [
      `Everyone has signed "${input.title}": ${input.names.join(", ")}.`,
      input.attached
        ? "The signed files are attached. A .asice file opens in DigiDoc."
        : "The files were too large to attach. Download them from the link.",
    ],
    { label: "Open the document", url: input.url },
  );
}
