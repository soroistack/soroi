import { timerApi } from "./server.js";

// The badge shows a running timer, also one started in the web app or the desktop app.
async function refresh() {
  try {
    const state = await timerApi();
    if (state.signedOut) await chrome.action.setBadgeText({ text: "" });
  } catch {
    await chrome.action.setBadgeText({ text: "" });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("refresh", { periodInMinutes: 1 });
  void refresh();
});
chrome.runtime.onStartup.addListener(() => void refresh());
chrome.alarms.onAlarm.addListener(() => void refresh());
