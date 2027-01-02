const FONT =
  "font-family:Figtree,'Avenir Next',Avenir,'Segoe UI',Helvetica,Arial,sans-serif";

const page = (
  background: string,
  color: string,
  rows: string,
) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kask &amp; Tamm Coffee</title>
<style>
@media (max-width:480px){.big{font-size:52px !important}.pad{padding-left:24px !important;padding-right:24px !important}}
</style>
</head>
<body style="margin:0;background:${background};color:${color};${FONT}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="${FONT}">
${rows}
</table>
</body>
</html>`;

export const DEMO_ADDRESS = "Kask & Tamm OÜ, Telliskivi 60a, 10412 Tallinn";

const WORDS = 'data-text="0"';

const row = (style: string, content: string) =>
  `<tr><td style="${style}"><div class="pad" style="max-width:504px;margin:0 auto;padding:40px 48px">${content}</div></td></tr>`;

const name = (style: string) =>
  `<p style="margin:0 0 56px;font-size:16px;line-height:24px;font-weight:800;${style}">Kask &amp; Tamm</p>`;

const text = (words: string, style = "") =>
  `<p ${WORDS} style="margin:0 0 20px;font-size:17px;line-height:27px;${style}">${words}</p>`;

const button = (words: string, url: string, style: string) =>
  `<a ${WORDS} href="${url}" style="display:inline-block;padding:15px 28px;border-radius:999px;font-size:16px;line-height:20px;font-weight:700;text-decoration:none;${style}">${words}</a>`;

const footer = (style: string) =>
  row(
    `font-size:13px;line-height:21px;${style}`,
    `<p style="margin:0">You get this because you said yes to our news in the shop or online.</p>
<p style="margin:0">{{postal_address}}</p>
<p style="margin:12px 0 0"><a href="{{unsubscribe_url}}" style="color:inherit">Unsubscribe</a></p>`,
  );

const taste = (color: string, words: string) =>
  `<td width="33%" style="font-size:15px;line-height:22px;font-weight:600"><div style="width:84px;height:84px;border-radius:50%;background:${color};margin:0 0 12px"></div><span>${words}</span></td>`;

export const gujiMail = page(
  "#fff8f3",
  "#2b1409",
  row(
    "background:#ffad7a",
    `${name("")}<h1 class="big" style="margin:0 0 24px;font-size:80px;line-height:0.95;font-weight:800;letter-spacing:-0.04em">Guji is back</h1>
<p style="margin:0 0 40px;font-size:19px;line-height:29px">The new harvest from Ethiopia came on Tuesday. We roast it light, so all three stay in the cup.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${taste("#f2683c", "Peach")}${taste("#fff3d1", "Jasmine")}${taste("#e0a106", "Acacia honey")}</tr></table>`,
  ) +
    row(
      "",
      `<p style="margin:0 0 4px;font-size:40px;line-height:48px;font-weight:800;letter-spacing:-0.02em">11.90&nbsp;€</p>
${text("for a 250 g bag, whole beans or ground for your brewer. We got 60 kg, and last year it was gone in five weeks.")}
${button("Order Guji", "https://kaskjatamm.test/pood/guji", "background:#2b1409;color:#ffffff")}`,
    ) +
    row(
      "background:#2b1409;color:#ffd9c2",
      `<h2 style="margin:0 0 12px;font-size:28px;line-height:34px;font-weight:800;letter-spacing:-0.02em;color:#ffffff">Taste it on Saturday at 11:00</h2>
${text("We brew three coffees next to each other in the Telliskivi shop. There are eight seats and it costs nothing.")}
<p style="margin:0;font-size:17px;line-height:27px;font-weight:700"><a href="https://kaskjatamm.test/degusteerimine" style="color:#ffad7a">Save your seat</a></p>`,
    ) +
    footer("color:#8a6450"),
);

export const autumnMail = page(
  "#33152e",
  "#f4d8cd",
  row(
    "",
    `${name("color:#ffffff")}<h1 class="big" style="margin:0 0 32px;font-size:68px;line-height:1;font-weight:800;letter-spacing:-0.04em"><span style="color:#d98bc0">Plum,</span><br><span style="color:#c98a5a">cocoa</span><br><span style="color:#ffffff">and a little smoke</span></h1>
${text("Our autumn roast is a blend of beans from Huila and Sidamo, made for dark evenings. It holds up well in milk.")}
${button("See the autumn roast", "https://kaskjatamm.test/sygis", "background:#f3b04b;color:#33152e")}`,
  ) + footer("color:#b58fa9"),
);

const price = (coffee: string, before: string, now: string) =>
  `<tr><td style="padding:10px 0;font-weight:700">${coffee}</td><td style="padding:10px 0;text-align:right;color:#7b8580">${before}</td><td style="padding:10px 0;text-align:right;font-weight:700">${now}</td></tr>`;

export const wholesaleMail = page(
  "#ffffff",
  "#16241d",
  row(
    "",
    `${name("color:#1d6b48")}<h1 style="margin:0 0 24px;font-size:36px;line-height:42px;font-weight:800;letter-spacing:-0.03em">Wholesale prices from 1 December</h1>
${text("Green coffee costs more this year, so a kilo costs more from December. Orders until 30 November keep the old price.")}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 28px;font-size:17px;line-height:25px">
${price("House espresso", "16.20&nbsp;€", "17.40&nbsp;€")}${price("Decaf", "18.60&nbsp;€", "19.30&nbsp;€")}${price("Filter of the month", "21.00&nbsp;€", "21.00&nbsp;€")}
</table>
${button("Order at the old price", "https://kaskjatamm.test/hulgi", "background:#1d6b48;color:#ffffff")}`,
  ) + footer("color:#7b8580"),
);

export const holidayMail = page(
  "#f3f9fd",
  "#0f2c44",
  row(
    "background:#b9dcf2",
    `${name("")}<h1 ${WORDS} class="big" style="margin:0;font-size:68px;line-height:1;font-weight:800;letter-spacing:-0.04em">We rest for a week</h1>`,
  ) +
    row(
      "",
      `${text("The roastery is closed from 23 to 30 January. Order by the 22nd and your beans leave before the break.")}
${text("If your subscription falls into that week, it comes three days early. You do not have to do anything.")}
${button("Change my subscription", "https://kaskjatamm.test/tellimus", "background:#0f2c44;color:#ffffff")}`,
    ) +
    footer("color:#5d7c92"),
);
