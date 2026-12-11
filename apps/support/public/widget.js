/* Soroi Support chat widget. One tag on any site:
   <script src="https://support.soroi.dev/widget.js" data-key="<inbox key>" defer></script>
   Optional: data-email and data-name for signed-in users, data-color for the button,
   data-mode="none" (no button; call SoroiSupport.open()) or "page" (fills the page).
   Plain JS without a build step, so it runs on any site. */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || window.SoroiSupport) return;
  var key = script.getAttribute("data-key");
  if (!key) {
    console.warn("[Soroi Support] The script tag needs data-key.");
    return;
  }
  var base = new URL(script.src).origin;
  var api = base + "/api/widget/" + encodeURIComponent(key) + "/";
  var mode = script.getAttribute("data-mode") || "bubble";
  var accent = script.getAttribute("data-color") || "";
  var identity = {
    email: script.getAttribute("data-email") || "",
    name: script.getAttribute("data-name") || "",
  };

  var storageKey = "soroi-support:" + key;
  var memoryToken = null;
  function readToken() {
    try {
      return localStorage.getItem(storageKey) || memoryToken;
    } catch (e) {
      return memoryToken;
    }
  }
  function token() {
    var value = readToken();
    if (value) return value;
    var bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    value = Array.prototype.map
      .call(bytes, function (b) {
        return ("0" + b.toString(16)).slice(-2);
      })
      .join("");
    memoryToken = value;
    try {
      localStorage.setItem(storageKey, value);
    } catch (e) {
      /* Private mode: the conversation lasts as long as the page. */
    }
    return value;
  }

  function call(path, body) {
    return fetch(api + path, {
      method: body ? "POST" : "GET",
      headers: body
        ? { "content-type": "application/json", "x-visitor-token": token() }
        : { "x-visitor-token": token() },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (response) {
      return response.json().then(function (data) {
        if (!response.ok) throw new Error(data.error || "Something went wrong.");
        return data;
      });
    });
  }

  var state = {
    open: mode === "page",
    config: { name: "Support", greeting: "" },
    messages: [],
    conversation: null,
    unread: 0,
    sending: false,
    error: "",
    seen: 0,
  };
  var events = null;

  var css =
    ":host{all:initial}" +
    "*{box-sizing:border-box;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}" +
    ".root{--bg:#fff;--soft:#f1f3f7;--fg:#161b2b;--muted:#5d6577;--accent:" +
    (accent || "#161b2b") +
    ";--ink:#fff;--team:#e9edf7;color:var(--fg)}" +
    "@media (prefers-color-scheme:dark){.root{--bg:#1b2030;--soft:#252b3d;--fg:#eef1f6;--muted:#a3abbd;--accent:" +
    (accent || "#e8ecf4") +
    ";--ink:#161b2b;--team:#2d3550}}" +
    ".launcher{position:fixed;right:20px;bottom:20px;z-index:2147483000;width:56px;height:56px;border:0;border-radius:50%;background:var(--accent);color:var(--ink);cursor:pointer;box-shadow:0 10px 30px -8px rgba(0,0,0,.35);display:grid;place-items:center;transition:transform .15s ease}" +
    ".launcher:hover{transform:scale(1.05)}.launcher:active{transform:scale(.96)}" +
    ".badge{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#e5484d;color:#fff;font-size:12px;font-weight:600;display:grid;place-items:center}" +
    ".panel{position:fixed;right:20px;bottom:88px;z-index:2147483000;width:min(380px,calc(100vw - 24px));height:min(580px,calc(100vh - 120px));background:var(--bg);border-radius:16px;box-shadow:0 24px 64px -16px rgba(0,0,0,.4);display:flex;flex-direction:column;overflow:hidden;animation:in .18s ease-out}" +
    ".panel.none{bottom:20px}" +
    ".panel.page{inset:0;width:auto;height:auto;border-radius:0;box-shadow:none;animation:none}" +
    ".page .inner{width:100%;max-width:640px;margin:0 auto;display:flex;flex-direction:column;min-height:0;flex:1}" +
    "@keyframes in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}" +
    ".head{padding:18px 20px 14px;background:var(--soft);display:flex;gap:12px;align-items:flex-start}" +
    ".title{font-size:16px;font-weight:650;margin:0}.greet{font-size:14px;color:var(--muted);margin:4px 0 0;line-height:1.45}" +
    ".x{margin-left:auto;border:0;background:transparent;color:var(--muted);cursor:pointer;width:32px;height:32px;border-radius:8px;font-size:20px;line-height:1}" +
    ".x:hover{background:var(--bg);color:var(--fg)}" +
    ".list{flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:10px}" +
    ".msg{max-width:85%;padding:9px 13px;border-radius:14px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}" +
    ".me{align-self:flex-end;background:var(--accent);color:var(--ink);border-bottom-right-radius:4px}" +
    ".team{align-self:flex-start;background:var(--team);border-bottom-left-radius:4px}" +
    ".who{font-size:12px;color:var(--muted);margin:0 0 2px 4px;align-self:flex-start}" +
    ".note{font-size:13px;color:var(--muted);text-align:center;margin:6px 0;line-height:1.45}" +
    ".mail{background:var(--soft);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:13px;color:var(--muted)}" +
    ".mail form{display:flex;gap:6px}" +
    "input,textarea{font-size:14px;color:var(--fg);background:var(--bg);border:1px solid rgba(120,130,150,.35);border-radius:10px;padding:9px 11px;outline:none;width:100%}" +
    "input:focus,textarea:focus{border-color:var(--accent)}" +
    ".compose{padding:12px;display:flex;gap:8px;align-items:flex-end;background:var(--soft)}" +
    "textarea{resize:none;max-height:140px;line-height:1.45}" +
    ".send,.save{border:0;border-radius:10px;background:var(--accent);color:var(--ink);font-weight:600;font-size:14px;padding:0 14px;height:38px;cursor:pointer;flex-shrink:0}" +
    ".send:disabled{opacity:.5;cursor:default}" +
    ".err{color:#e5484d;font-size:13px;padding:0 16px 8px;background:var(--soft)}" +
    ".brand{font-size:11px;color:var(--muted);text-align:center;padding:0 0 8px;background:var(--soft)}" +
    ".brand a{color:inherit}";

  var host = document.createElement("div");
  host.setAttribute("data-soroi-support", "");
  var shadow = host.attachShadow({ mode: "open" });
  var root = document.createElement("div");
  root.className = "root";
  var style = document.createElement("style");
  style.textContent = css;
  shadow.appendChild(style);
  shadow.appendChild(root);

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  var chatIcon =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  var closeIcon =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  var draft = "";
  var listNode = null;

  function hasEmail() {
    return Boolean(identity.email) || (state.conversation && state.conversation.hasEmail);
  }

  function render() {
    var focused = shadow.activeElement && shadow.activeElement.tagName === "TEXTAREA";
    root.textContent = "";
    if (mode === "bubble") {
      var launcher = el("button", "launcher");
      launcher.type = "button";
      launcher.setAttribute("aria-label", state.open ? "Close the chat" : "Open the chat");
      launcher.innerHTML = state.open ? closeIcon : chatIcon;
      if (!state.open && state.unread > 0) launcher.appendChild(el("span", "badge", String(state.unread)));
      launcher.onclick = function () {
        state.open ? close() : open();
      };
      root.appendChild(launcher);
    }
    if (!state.open) return;

    var panel = el("div", "panel" + (mode === "page" ? " page" : mode === "none" ? " none" : ""));
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Chat with " + state.config.name);
    var inner = el("div", "inner");
    if (mode !== "page") inner = panel;
    else panel.appendChild(inner);

    var head = el("div", "head");
    var titles = el("div");
    titles.appendChild(el("p", "title", state.config.name));
    if (state.config.greeting) titles.appendChild(el("p", "greet", state.config.greeting));
    head.appendChild(titles);
    if (mode === "none") {
      var x = el("button", "x");
      x.type = "button";
      x.setAttribute("aria-label", "Close the chat");
      x.innerHTML = closeIcon;
      x.onclick = close;
      head.appendChild(x);
    }
    inner.appendChild(head);

    var list = el("div", "list");
    listNode = list;
    if (state.messages.length === 0) {
      list.appendChild(el("p", "note", "Write your question below. We answer here, and by e-mail if you leave your address."));
    }
    var lastWho = null;
    state.messages.forEach(function (item) {
      if (item.author === "team" && item.name !== lastWho) list.appendChild(el("p", "who", item.name));
      lastWho = item.author === "team" ? item.name : null;
      list.appendChild(el("div", "msg " + (item.author === "team" ? "team" : "me"), item.body));
    });
    if (state.conversation && state.conversation.status === "closed") {
      list.appendChild(el("p", "note", "This conversation is closed. Write again to start a new one."));
    }
    var askEmail = state.messages.length > 0 && !hasEmail();
    if (askEmail) {
      var box = el("div", "mail");
      box.appendChild(el("span", null, "Leave your e-mail to get the answer there too."));
      var form = el("form");
      var input = el("input");
      input.type = "email";
      input.required = true;
      input.placeholder = "you@example.com";
      input.setAttribute("aria-label", "Your e-mail");
      var save = el("button", "save", "Save");
      save.type = "submit";
      form.appendChild(input);
      form.appendChild(save);
      form.onsubmit = function (event) {
        event.preventDefault();
        call("contact", { email: input.value, name: identity.name || undefined })
          .then(apply)
          .catch(showError);
      };
      box.appendChild(form);
      list.appendChild(box);
    }
    inner.appendChild(list);

    if (state.error) inner.appendChild(el("div", "err", state.error));
    var compose = el("form", "compose");
    var area = el("textarea");
    area.rows = 1;
    area.placeholder = "Write a message";
    area.setAttribute("aria-label", "Message");
    area.value = draft;
    area.oninput = function () {
      draft = area.value;
      area.style.height = "auto";
      area.style.height = area.scrollHeight + "px";
      send.disabled = !draft.trim() || state.sending;
    };
    area.onkeydown = function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submit();
      }
    };
    var send = el("button", "send", state.sending ? "..." : "Send");
    send.type = "submit";
    send.disabled = !draft.trim() || state.sending;
    compose.onsubmit = function (event) {
      event.preventDefault();
      submit();
    };
    compose.appendChild(area);
    compose.appendChild(send);
    inner.appendChild(compose);
    var brand = el("div", "brand");
    var link = el("a", null, "Soroi Support");
    link.href = "https://soroi.dev";
    link.target = "_blank";
    link.rel = "noopener";
    brand.appendChild(document.createTextNode("Runs on "));
    brand.appendChild(link);
    inner.appendChild(brand);
    root.appendChild(panel);
    list.scrollTop = list.scrollHeight;
    if (focused || mode === "page") area.focus();
  }

  function teamCount(messages) {
    return messages.filter(function (item) {
      return item.author === "team";
    }).length;
  }

  function apply(data) {
    state.error = "";
    state.conversation = data.conversation;
    state.messages = data.messages || [];
    var team = teamCount(state.messages);
    if (state.open) state.seen = team;
    state.unread = Math.max(0, team - state.seen);
    if (state.conversation) listen();
    render();
  }

  function showError(error) {
    state.sending = false;
    state.error = error.message || "Something went wrong.";
    render();
  }

  function load() {
    return call("thread").then(apply).catch(function () {});
  }

  function submit() {
    var body = draft.trim();
    if (!body || state.sending) return;
    state.sending = true;
    state.messages = state.messages.concat([{ id: "pending", author: "customer", body: body }]);
    draft = "";
    render();
    call("messages", {
      body: body,
      email: identity.email || undefined,
      name: identity.name || undefined,
      pageUrl: location.href,
    })
      .then(function (data) {
        state.sending = false;
        apply(data);
      })
      .catch(function (error) {
        draft = body;
        state.messages = state.messages.filter(function (item) {
          return item.id !== "pending";
        });
        showError(error);
      });
  }

  // Live answers over server-sent events. The server e-mails answers only while no widget listens.
  function listen() {
    if (events || typeof EventSource === "undefined") return;
    events = new EventSource(api + "events?token=" + encodeURIComponent(token()));
    events.onmessage = load;
  }

  function open() {
    state.open = true;
    state.seen = teamCount(state.messages);
    state.unread = 0;
    render();
  }

  function close() {
    if (mode === "page") return;
    state.open = false;
    render();
  }

  window.SoroiSupport = {
    open: open,
    close: close,
    toggle: function () {
      state.open ? close() : open();
    },
    identify: function (person) {
      identity.email = (person && person.email) || identity.email;
      identity.name = (person && person.name) || identity.name;
      render();
    },
  };

  function start() {
    document.body.appendChild(host);
    render();
    call("config")
      .then(function (config) {
        state.config = config;
        render();
      })
      .catch(function (error) {
        console.warn("[Soroi Support] " + error.message);
      });
    if (readToken()) load();
  }

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
