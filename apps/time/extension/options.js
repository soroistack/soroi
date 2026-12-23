import { SERVERS, serverUrl, timerApi } from "./server.js";

const select = document.getElementById("server");
for (const [url, name] of Object.entries(SERVERS)) {
  select.append(
    Object.assign(document.createElement("option"), {
      value: url,
      textContent: name,
    }),
  );
}
select.value = await serverUrl();
select.addEventListener("change", async () => {
  await chrome.storage.local.set({ server: select.value });
  await timerApi().catch(() => undefined);
});
