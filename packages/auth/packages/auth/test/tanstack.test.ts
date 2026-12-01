import { expect, mock, test } from "bun:test";

let response: Headers | null = null;
mock.module("@tanstack/react-router", () => ({ redirect: () => new Error("redirect") }));
mock.module("@tanstack/react-start/server", () => ({
  getRequest: () => new Request("https://app.example.test/"),
  setCookie: () => {},
  getResponseHeaders: () => {
    if (!response) throw new Error("No StartEvent found in AsyncLocalStorage.");
    return response;
  },
}));

test("sendCookies adds withRequest cookies to the TanStack response, and keeps the ones there", async () => {
  const { sendCookies } = await import("../src/adapters/tanstack.js");
  const cookies = new Headers();
  cookies.append("set-cookie", "a_session=1; Path=/; Max-Age=31536000");
  cookies.append("set-cookie", "b=2; Path=/; Max-Age=0");

  response = new Headers();
  response.append("set-cookie", "theme=dark; Path=/");
  expect(sendCookies(cookies)).toBe(true);
  expect(response.getSetCookie()).toEqual(["theme=dark; Path=/", "a_session=1; Path=/; Max-Age=31536000", "b=2; Path=/; Max-Age=0"]);

  response = null;
  expect(sendCookies(cookies)).toBe(false);
  expect(sendCookies(new Headers())).toBe(true);
});
