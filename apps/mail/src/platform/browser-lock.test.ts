import { lockProof, signUnlockTicket } from "@soroi/suite/browser-lock";
import { expect, it } from "vitest";
import {
  lockedRequest,
  unlockStateCookie,
  unlockWithTicket,
} from "~/platform/browser-lock";
import { env } from "~/platform/env";

const secret = env.MAIL_RELAY_SECRET!;

function request(cookie: string) {
  return new Request("http://mail.soroi.localhost/", { headers: { cookie } });
}

const seen = (cookie: string) =>
  lockedRequest(request(cookie)).headers.get("cookie");

it("hides the shared session in a browser that Account did not confirm", () => {
  const proof = lockProof(secret, "mail-browser", "session-1");
  expect(seen("soroi_session=session-1; theme=dark")).not.toContain(
    "session-1",
  );
  expect(seen(`soroi_session=session-2; mail_browser=${proof}`)).not.toContain(
    "session-2",
  );
  expect(seen(`soroi_session=session-1; mail_browser=${proof}`)).toContain(
    "session-1",
  );
});

it("unlocks only with a ticket for this browser, session and app", () => {
  const [state = ""] = unlockStateCookie("state-1", "/mail/1/inbox").split(";");
  const { headers } = request(`soroi_session=session-1; ${state}`);
  const ticket = (app: "mail" | "deploy", sessionToken: string) =>
    signUnlockTicket(secret, { app, state: "state-1", sessionToken });
  expect(unlockWithTicket(headers, ticket("mail", "session-1"))?.path).toBe(
    "/mail/1/inbox",
  );
  expect(unlockWithTicket(headers, ticket("mail", "session-2"))).toBeNull();
  expect(unlockWithTicket(headers, ticket("deploy", "session-1"))).toBeNull();
});
