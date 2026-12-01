const SUPABASE_URL = "https://uwwdemopndgcwnuejwcu.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_qCr5CW6KIbO4BhBPFRJ7Rg_xNs4bKv0";
const ORDERS_ENDPOINT = `${SUPABASE_URL}/functions/v1/orders`;
const STORE_ID = "adel";
const CUSTOMER_ORDER_KEY = "adel-food-order-id";

const products = [
  { id: "mojito", name: "Мохито", price: 650 },
  { id: "veggie", name: "Салат с овощами", price: 800 },
  { id: "milkshake", name: "Милкшейк", price: 800 },
  { id: "pasta", name: "Макароны с сыром", price: 1000 },
  { id: "fruit", name: "Фруктовый салат", price: 800 },
];

const cart = new Map();
const statusDetails = {
  pending: ["Заказ отправлен", "Продавец скоро увидит его."],
  accepted: ["Заказ принят", "Продавец готовит ваш заказ."],
  delivered: ["Заказ отдан", "Подтвердите, пожалуйста, получили ли вы заказ."],
  confirmed: ["Заказ получен", "Приятного аппетита! Спасибо за заказ."],
  not_delivered: ["Заказ не получен", "Продавец увидит, что заказ ещё не получен."],
};

const byId = (id) => document.getElementById(id);
const formatPrice = (price) => `${new Intl.NumberFormat("ru-RU").format(price)} тг`;
let sellerCode = "";
let currentOrderId = localStorage.getItem(CUSTOMER_ORDER_KEY);
let pollingTimer;

function showMessage(element, text, isError = true) {
  element.textContent = text;
  element.classList.toggle("success-message", !isError && Boolean(text));
}

async function ordersRequest(payload) {
  let response;
  try {
    response = await fetch(ORDERS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ ...payload, store: STORE_ID }),
    });
  } catch (error) {
    console.error("Ошибка соединения с сервером заказов:", error);
    throw new Error("Не удалось подключиться к серверу. Проверьте интернет.");
  }

  let result;
  try {
    result = await response.json();
  } catch (error) {
    console.error("Сервер заказов вернул некорректный ответ:", error);
    throw new Error("Сервер заказов вернул некорректный ответ.");
  }
  if (!response.ok) throw new Error(result.error || "Не удалось выполнить запрос.");
  return result;
}

function getCartLines() {
  return products
    .filter((product) => cart.has(product.id))
    .map((product) => ({ ...product, quantity: cart.get(product.id) }));
}

function getCartTotal() {
  return getCartLines().reduce((total, item) => total + item.price * item.quantity, 0);
}

function renderCart() {
  const quantity = [...cart.values()].reduce((sum, itemQuantity) => sum + itemQuantity, 0);
  byId("cart-count").textContent = String(quantity);
  byId("cart-items").replaceChildren();

  for (const item of getCartLines()) {
    const line = document.createElement("article");
    line.className = "cart-item";
    const details = document.createElement("div");
    const name = document.createElement("h3");
    name.textContent = item.name;
    const unitPrice = document.createElement("span");
    unitPrice.className = "cart-item-price";
    unitPrice.textContent = `${formatPrice(item.price)} за шт.`;
    details.append(name, unitPrice);

    const lineTotal = document.createElement("span");
    lineTotal.className = "cart-item-total";
    lineTotal.textContent = formatPrice(item.price * item.quantity);

    const controls = document.createElement("div");
    controls.className = "quantity-control";
    controls.setAttribute("aria-label", `Количество: ${item.name}`);
    for (const [change, label] of [[-1, "Уменьшить количество"], [1, "Увеличить количество"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.change = String(change);
      button.dataset.id = item.id;
      button.setAttribute("aria-label", `${label}: ${item.name}`);
      button.textContent = change < 0 ? "−" : "+";
      controls.append(button);
      if (change < 0) {
        const count = document.createElement("span");
        count.textContent = String(item.quantity);
        controls.append(count);
      }
    }

    line.append(details, lineTotal, controls);
    byId("cart-items").append(line);
  }

  byId("cart-total").textContent = formatPrice(getCartTotal());
  byId("cart-empty").hidden = quantity > 0;
  byId("cart-footer").hidden = quantity === 0;
}

function setCartOpen(isOpen) {
  const panel = byId("cart-panel");
  const backdrop = byId("cart-backdrop");
  panel.classList.toggle("is-open", isOpen);
  panel.setAttribute("aria-hidden", String(!isOpen));
  backdrop.hidden = !isOpen;
  document.body.classList.toggle("cart-open", isOpen);
  if (isOpen) {
    requestAnimationFrame(() => backdrop.classList.add("is-visible"));
    byId("close-cart").focus();
  } else {
    backdrop.classList.remove("is-visible");
  }
}

function renderCheckoutSummary() {
  const summary = byId("checkout-summary");
  summary.replaceChildren();
  for (const item of getCartLines()) {
    const line = document.createElement("div");
    line.className = "checkout-line";
    const name = document.createElement("span");
    name.textContent = `${item.name} × ${item.quantity}`;
    const amount = document.createElement("span");
    amount.textContent = formatPrice(item.price * item.quantity);
    line.append(name, amount);
    summary.append(line);
  }

  const total = document.createElement("div");
  total.className = "checkout-total";
  const totalLabel = document.createElement("span");
  totalLabel.textContent = "Итого";
  const totalAmount = document.createElement("span");
  totalAmount.textContent = formatPrice(getCartTotal());
  total.append(totalLabel, totalAmount);
  summary.append(total);
}

function openCheckout() {
  if (!cart.size) return;
  setCartOpen(false);
  showMessage(byId("checkout-message"), "");
  renderCheckoutSummary();
  byId("checkout-modal").classList.remove("hidden");
  byId("close-checkout").focus();
}

function closeCheckout() {
  byId("checkout-modal").classList.add("hidden");
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  if (!button.dataset.originalLabel) button.dataset.originalLabel = button.textContent;
  button.textContent = busy ? label : button.dataset.originalLabel;
}

async function submitOrder() {
  const button = byId("submit-order");
  const lines = getCartLines();
  if (!lines.length) return;
  setBusy(button, true, "Отправляем заказ…");
  showMessage(byId("checkout-message"), "");
  try {
    const result = await ordersRequest({
      action: "create",
      items: lines.map(({ id, quantity }) => ({ id, quantity })),
    });
    if (!result.order || !statusDetails[result.order.status]) {
      throw new Error("Сервер вернул некорректный заказ.");
    }
    currentOrderId = result.order.id;
    localStorage.setItem(CUSTOMER_ORDER_KEY, currentOrderId);
    cart.clear();
    renderCart();
    closeCheckout();
    renderCustomerOrder(result.order);
    byId("customer-order").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch (error) {
    showMessage(byId("checkout-message"), error.message);
  } finally {
    setBusy(button, false, "");
  }
}

function renderCustomerOrder(order) {
  const section = byId("customer-order");
  const content = byId("customer-order-content");
  section.classList.remove("hidden");
  content.replaceChildren();

  const details = document.createElement("div");
  const badge = document.createElement("span");
  badge.className = "order-status";
  const dot = document.createElement("span");
  dot.className = "status-dot";
  dot.setAttribute("aria-hidden", "true");
  badge.append(dot, document.createTextNode(statusDetails[order.status][0]));

  const title = document.createElement("p");
  title.className = "customer-status-title";
  title.textContent = statusDetails[order.status][0];
  const copy = document.createElement("p");
  copy.className = "customer-status-copy";
  copy.textContent = statusDetails[order.status][1];
  details.append(badge, title, copy);

  if (order.status === "delivered") {
    const actions = document.createElement("div");
    actions.className = "confirm-actions";
    for (const [confirmed, label] of [[true, "Да, получил(а)"], [false, "Нет, не получил(а)"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `button ${confirmed ? "button-dark" : "button-outline"} button-small`;
      button.textContent = label;
      button.addEventListener("click", () => confirmOrder(confirmed, button));
      actions.append(button);
    }
    details.append(actions);
  }

  const total = document.createElement("span");
  total.className = "customer-order-total";
  total.textContent = formatPrice(order.total);
  content.append(details, total);
}

async function refreshCustomerOrder() {
  if (!currentOrderId) return;
  try {
    const result = await ordersRequest({ action: "get", orderId: currentOrderId });
    if (!result.order || !statusDetails[result.order.status]) {
      throw new Error("Сервер вернул некорректный статус заказа.");
    }
    renderCustomerOrder(result.order);
  } catch (error) {
    console.error("Не удалось обновить статус заказа:", error);
    showMessage(byId("customer-order-content"), `Не удалось обновить заказ: ${error.message}`);
  }
}

async function confirmOrder(confirmed, button) {
  setBusy(button, true, "Сохраняем…");
  try {
    const result = await ordersRequest({
      action: "customer-confirm",
      orderId: currentOrderId,
      confirmed,
    });
    renderCustomerOrder(result.order);
  } catch (error) {
    setBusy(button, false, "");
    showMessage(byId("customer-order-content"), error.message);
  }
}

function renderSellerOrders(orders) {
  const container = byId("seller-orders");
  container.replaceChildren();
  if (!orders.length) {
    const empty = document.createElement("p");
    empty.className = "empty-orders";
    empty.textContent = "Заказов пока нет. Новые появятся здесь автоматически.";
    container.append(empty);
    return;
  }

  for (const order of orders) {
    const card = document.createElement("article");
    card.className = "seller-order";
    const top = document.createElement("div");
    top.className = "seller-order-top";
    const number = document.createElement("strong");
    number.textContent = `Заказ №${order.id.slice(0, 8).toUpperCase()}`;
    const time = document.createElement("span");
    time.className = "order-time";
    time.textContent = new Date(order.created_at).toLocaleString("ru-RU", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
    top.append(number, time);

    const items = document.createElement("p");
    items.className = "seller-order-items";
    items.textContent = order.items.map((item) => `${item.name} × ${item.quantity}`).join(" · ");
    const bottom = document.createElement("div");
    bottom.className = "seller-order-bottom";
    const amount = document.createElement("span");
    amount.className = "seller-order-total";
    amount.textContent = formatPrice(order.total);
    bottom.append(amount);

    if (order.status === "pending" || order.status === "accepted") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button-dark";
      button.textContent = order.status === "pending" ? "Принять заказ" : "Заказ отдан";
      button.addEventListener("click", () => advanceOrder(order.id, order.status, button));
      bottom.append(button);
    } else {
      const note = document.createElement("span");
      note.className = order.status === "not_delivered" ? "seller-order-note" : "order-time";
      note.textContent = {
        delivered: "Ждём подтверждения покупателя",
        confirmed: "Покупатель получил заказ",
        not_delivered: "Покупатель сообщил: заказ не получен",
      }[order.status];
      bottom.append(note);
    }

    card.append(top, items, bottom);
    container.append(card);
  }
}

async function refreshSellerOrders() {
  if (!sellerCode) return;
  try {
    const result = await ordersRequest({ action: "seller-list", sellerCode });
    if (!Array.isArray(result.orders)) throw new Error("Сервер вернул некорректный список заказов.");
    renderSellerOrders(result.orders);
    showMessage(byId("seller-message"), "");
  } catch (error) {
    console.error("Не удалось обновить список заказов:", error);
    showMessage(byId("seller-message"), error.message);
  }
}

async function sellerLogin() {
  const codeInput = byId("seller-code");
  const code = codeInput.value.trim();
  if (!code) {
    showMessage(byId("seller-message"), "Введите код продавца.");
    return;
  }
  const button = byId("seller-login-button");
  setBusy(button, true, "Проверяем…");
  showMessage(byId("seller-message"), "");
  try {
    const result = await ordersRequest({ action: "seller-list", sellerCode: code });
    if (!Array.isArray(result.orders)) throw new Error("Сервер вернул некорректный список заказов.");
    sellerCode = code;
    codeInput.value = "";
    byId("seller-login").classList.add("hidden");
    byId("seller-dashboard").classList.remove("hidden");
    renderSellerOrders(result.orders);
  } catch (error) {
    showMessage(byId("seller-message"), error.message);
  } finally {
    setBusy(button, false, "");
  }
}

async function advanceOrder(orderId, status, button) {
  setBusy(button, true, "Обновляем…");
  try {
    await ordersRequest({
      action: status === "pending" ? "seller-accept" : "seller-deliver",
      sellerCode,
      orderId,
    });
    await refreshSellerOrders();
    await refreshCustomerOrder();
  } catch (error) {
    setBusy(button, false, "");
    showMessage(byId("seller-message"), error.message);
  }
}

function sellerLogout() {
  sellerCode = "";
  byId("seller-dashboard").classList.add("hidden");
  byId("seller-login").classList.remove("hidden");
  byId("seller-orders").replaceChildren();
  showMessage(byId("seller-message"), "");
}

document.querySelectorAll("[data-add]").forEach((button) => {
  button.addEventListener("click", () => {
    const id = button.dataset.add;
    cart.set(id, (cart.get(id) || 0) + 1);
    renderCart();
    button.innerHTML = 'Добавлено <span aria-hidden="true">✓</span>';
    window.setTimeout(() => {
      button.innerHTML = 'Добавить <span aria-hidden="true">＋</span>';
    }, 900);
  });
});

byId("cart-items").addEventListener("click", (event) => {
  const button = event.target.closest("[data-change]");
  if (!button) return;
  const id = button.dataset.id;
  const nextQuantity = (cart.get(id) || 0) + Number(button.dataset.change);
  if (nextQuantity > 0) cart.set(id, nextQuantity);
  else cart.delete(id);
  renderCart();
});

byId("open-cart").addEventListener("click", () => setCartOpen(true));
byId("close-cart").addEventListener("click", () => setCartOpen(false));
byId("cart-backdrop").addEventListener("click", () => setCartOpen(false));
byId("checkout-button").addEventListener("click", openCheckout);
byId("close-checkout").addEventListener("click", closeCheckout);
byId("checkout-modal").addEventListener("click", (event) => {
  if (event.target === byId("checkout-modal")) closeCheckout();
});
byId("submit-order").addEventListener("click", submitOrder);
byId("seller-login-button").addEventListener("click", sellerLogin);
byId("seller-code").addEventListener("keydown", (event) => {
  if (event.key === "Enter") sellerLogin();
});
byId("seller-logout").addEventListener("click", sellerLogout);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (cartPanelIsOpen()) setCartOpen(false);
    if (!byId("checkout-modal").classList.contains("hidden")) closeCheckout();
  }
});

function cartPanelIsOpen() {
  return byId("cart-panel").classList.contains("is-open");
}

renderCart();
if (currentOrderId) {
  byId("customer-order").classList.remove("hidden");
  refreshCustomerOrder();
}
pollingTimer = window.setInterval(() => {
  refreshCustomerOrder();
  refreshSellerOrders();
}, 6000);
window.addEventListener("pagehide", () => window.clearInterval(pollingTimer));
