(() => {
  const config = window.__SOROI_APP__;
  const inSuite = (href) => {
    const url = new URL(href, location.href);
    return (
      url.protocol === config.protocol &&
      (url.hostname === config.domain || url.hostname.endsWith(`.${config.domain}`))
    );
  };
  if (!inSuite(location.href)) return;

  // The navigation handler also sees iframe loads, so it cannot tell a link click from an embed.
  // A click on a link outside Soroi asks the native side to open it in the browser.
  document.addEventListener(
    "click",
    (event) => {
      if (event.defaultPrevented || event.button > 1) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link) return;
      const url = new URL(link.href, location.href);
      if (!/^https?:$/.test(url.protocol) || inSuite(url.href)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      location.href = `soroi-open:${url.href}`;
    },
    true,
  );

  if (config.mac) return;

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey && !event.altKey && !event.shiftKey && /^[1-9]$/.test(event.key)) {
        const target = config.apps[Number(event.key) - 1];
        if (!target) return;
        event.preventDefault();
        location.href = target;
      } else if ((event.ctrlKey && event.key.toLowerCase() === "r") || event.key === "F5") {
        event.preventDefault();
        location.reload();
      } else if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        history.back();
      } else if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        history.forward();
      }
    },
    true,
  );
})();
