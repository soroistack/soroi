// Takes the place of https://connect.facebook.net/en_US/sdk.js: only what the WhatsApp signup uses.
(() => {
  const origin = new URL(document.currentScript.src).origin;
  window.FB = {
    init() {},
    login(done) {
      const popup = window.open(
        origin + "/whatsapp-signup",
        "fake-meta",
        "width=520,height=640",
      );
      const finish = (answer) => {
        window.removeEventListener("message", listen);
        clearInterval(timer);
        done(answer);
      };
      const listen = (event) => {
        if (event.origin === origin && event.data && event.data.fakeCode)
          finish({ authResponse: { code: event.data.fakeCode } });
      };
      window.addEventListener("message", listen);
      const timer = setInterval(() => {
        if (!popup || popup.closed) finish({ authResponse: null });
      }, 500);
    },
  };
  if (window.fbAsyncInit) window.fbAsyncInit();
})();
