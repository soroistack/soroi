// A stand-in for a real app: it renders from the JSON files that `translate pull` writes.
// Three pages, so the in-page editor has texts behind a flow (checkout needs a cart) and a login (account).
// ?branch=<name> plays a feature's staging site: its files come from `translate pull --branch <name>`,
// and the in-page editor saves to that branch.
const params = new URLSearchParams(location.search);
const lang = params.get("lang") ?? "en";
const branch = params.get("branch");
document.documentElement.lang = lang;
if (branch) {
  const editor = document.querySelector("script[data-project]");
  if (editor) editor.dataset.branch = branch;
}

const folder = branch
  ? `/locales/branches/${encodeURIComponent(branch)}`
  : "/locales";
const messages = await fetch(`${folder}/${lang}.json`).then((response) =>
  response.json(),
);

function t(key) {
  const value = key.split(".").reduce((node, part) => node?.[part], messages);
  return escape(typeof value === "string" ? value : key);
}

function escape(text) {
  return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
}

function link(path) {
  return `${path}?lang=${lang}${branch ? `&branch=${encodeURIComponent(branch)}` : ""}`;
}

const languages = ["et", "en", "ru"]
  .map(
    (code) =>
      `<a href="${link(location.pathname).replace(`lang=${lang}`, `lang=${code}`)}" ${code === lang ? 'aria-current="page"' : ""}>${code.toUpperCase()}</a>`,
  )
  .join("");

const inCart = sessionStorage.getItem("demo:cart") === "1";
const signedIn = sessionStorage.getItem("demo:user") !== null;

function productPage() {
  document.title = "Linen tote bag · Demo shop";
  return `
    <section class="product">
      <div class="photo"></div>
      <div>
        <h1>Linen tote bag</h1>
        <p class="price">24 €</p>
        <button data-action="add">${t("product.add_to_cart")}</button>
        <p class="stock">${t("product.out_of_stock")}</p>
      </div>
    </section>`;
}

function checkoutPage() {
  document.title = "Checkout · Demo shop";
  if (!inCart) {
    return `<section class="checkout"><p class="empty">The cart is empty. Add the tote bag first.</p><p><a href="${link("/")}">${t("nav.home")}</a></p></section>`;
  }
  return `
    <section class="checkout">
      <h2>${t("checkout.title")}</h2>
      <h3>${t("delivery.title")}</h3>
      <label><input type="radio" name="d" checked /> ${t("delivery.parcel_machine")}</label>
      <label><input type="radio" name="d" /> ${t("delivery.courier")}</label>
      <p><a href="#">${t("delivery.track")}</a></p>
      <label><input type="checkbox" /> ${t("checkout.terms")}</label>
      <button class="pay">${t("checkout.pay_button")}</button>
    </section>`;
}

function accountPage() {
  document.title = "Account · Demo shop";
  if (!signedIn) {
    return `
      <form class="checkout" data-action="sign-in">
        <h2>Sign in</h2>
        <label>E-mail <input name="email" type="email" value="demo@shop.test" required /></label>
        <button>Sign in</button>
      </form>`;
  }
  return `
    <section class="checkout">
      <h2>${t("account.title")}</h2>
      <button data-action="sign-out">${t("account.logout")}</button>
    </section>`;
}

const pages = {
  "/": productPage,
  "/checkout": checkoutPage,
  "/account": accountPage,
};
const page = pages[location.pathname] ?? productPage;

document.querySelector("#app").innerHTML = `
  <header>
    <strong>Demo shop</strong>
    <nav><a href="${link("/")}">${t("nav.home")}</a><a href="${link("/checkout")}">${t("nav.cart")}</a><a href="${link("/account")}">${t("account.title")}</a></nav>
    <span class="langs">${languages}</span>
  </header>
  <main>${page()}</main>
  <footer><a href="#">${t("footer.contact")}</a><span>${t("footer.copyright")}</span></footer>
`;

document.addEventListener("click", (event) => {
  const action = event.target.closest?.("[data-action]")?.dataset.action;
  if (action === "add") {
    sessionStorage.setItem("demo:cart", "1");
    location.href = link("/checkout");
  }
  if (action === "sign-out") {
    sessionStorage.removeItem("demo:user");
    location.reload();
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.dataset.action !== "sign-in") return;
  event.preventDefault();
  sessionStorage.setItem("demo:user", new FormData(event.target).get("email"));
  location.reload();
});
