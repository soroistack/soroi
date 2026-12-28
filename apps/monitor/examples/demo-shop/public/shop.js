// Demo Shop front end. Each bug below is on purpose: Soroi Monitor catches it.

const products = [
  { id: "mug", name: "Kintsugi mug", price: 2400, discount: { percent: 20 } },
  { id: "bowl", name: "Rice bowl", price: 1800, discount: { percent: 10 } },
  { id: "socks", name: "Wool socks", price: 1200 },
];

const cart = [];

function formatPrice(cents) {
  return `${(cents / 100).toFixed(2)} €`;
}

function linePrice(item) {
  // Bug: socks have no discount, so item.discount is undefined.
  const percent = item.discount.percent;
  return Math.round(item.price * (1 - percent / 100));
}

function renderCartLine(item) {
  return `<li><span>${item.name}</span><span>${formatPrice(linePrice(item))}</span></li>`;
}

function renderCart() {
  const list = document.querySelector("#cart");
  list.innerHTML = cart.map(renderCartLine).join("");
  document.querySelector("#cart-empty").hidden = cart.length > 0;
}

function addToCart(productId) {
  const product = products.find((candidate) => candidate.id === productId);
  cart.push(product);
  renderCart();
}

function formatDeliveryDate(order) {
  // Bug: the API sends "tomorrow" for express orders, not an ISO date.
  return new Date(order.deliveryDate).toISOString().slice(0, 10);
}

function showDeliveryDate() {
  const order = { id: 1042, deliveryDate: "tomorrow" };
  document.querySelector("#delivery").textContent = formatDeliveryDate(order);
}

async function applyCoupon() {
  const response = await fetch("/api/coupons/WINTER");
  const coupon = await response.json();
  // Bug: an expired coupon comes back as null.
  document.querySelector("#coupon").textContent = `${coupon.code} applied`;
}

async function checkout() {
  // Bug: pickup orders send no shipping block. The server expects one.
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: cart.map((item) => item.id), pickup: true }),
  });
  document.querySelector("#checkout-result").textContent = response.ok
    ? "Order placed"
    : `Checkout failed (${response.status})`;
}

async function trackOrder() {
  const response = await fetch("/api/orders/9999");
  document.querySelector("#track-result").textContent = response.ok
    ? "On its way"
    : `Tracking failed (${response.status})`;
}

async function crashServer() {
  await fetch("/api/report", { method: "POST" });
  document.querySelector("#crash-result").textContent =
    "The report job crashed the server. It restarts in a second.";
}

function onAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const actions = {
    "add-mug": () => addToCart("mug"),
    "add-socks": () => addToCart("socks"),
    delivery: showDeliveryDate,
    coupon: applyCoupon,
    checkout,
    track: trackOrder,
    crash: crashServer,
  };
  actions[button.dataset.action]?.();
}

window.SoroiMonitor?.setUser({ id: "u_4821", email: "mari@example.com" });
document.addEventListener("click", onAction);
renderCart();
