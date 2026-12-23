import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  graph,
  GRAPH_VERSION,
  metaReady,
} from "~/features/channels/server/graph";
import { connectChannel } from "~/features/channels/server/service";
import { env } from "~/platform/env";

/** What the browser needs to open Meta's WhatsApp signup. All of it is public. Null while it is not set up. */
export function whatsAppSetup() {
  if (!metaReady || !env.META_WHATSAPP_CONFIG_ID) return null;
  return {
    sdkUrl: `${env.META_FAKE_URL ?? "https://connect.facebook.net"}/en_US/sdk.js`,
    appId: env.META_APP_ID!,
    configId: env.META_WHATSAPP_CONFIG_ID,
    version: GRAPH_VERSION,
    fakeOrigin: env.META_FAKE_URL ?? null,
  };
}

export type WhatsAppSetup = NonNullable<ReturnType<typeof whatsAppSetup>>;

export type WhatsAppSignup = {
  code: string;
  wabaId: string;
  phoneNumberId: string;
  pin: string;
};

type PhoneNumber = {
  id: string;
  display_phone_number: string;
  verified_name?: string;
};

function refuse(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

/** Finishes Meta's signup window: the ids come from the browser, so the token must own them. */
export async function connectWhatsApp(
  db: Db,
  actor: Actor,
  { code, wabaId, phoneNumberId, pin }: WhatsAppSignup,
) {
  const exchanged = await graph<{ access_token: string }>(
    "oauth/access_token",
    {
      query: {
        client_id: env.META_APP_ID!,
        client_secret: env.META_APP_SECRET!,
        code,
      },
    },
  );
  if (!exchanged.ok) {
    console.error("The WhatsApp signup failed", exchanged.error);
    refuse("Meta did not finish the signup. Connect again.");
  }
  const token = exchanged.data.access_token;
  const numbers = await graph<{ data: PhoneNumber[] }>(
    `${wabaId}/phone_numbers`,
    { token, query: { limit: "100" } },
  );
  if (!numbers.ok) {
    console.error("The WhatsApp numbers did not load", numbers.error);
    refuse("Meta did not show the number to Soroi. Connect again.");
  }
  const number = numbers.data.data.find((item) => item.id === phoneNumberId);
  if (!number) refuse("Meta did not give Soroi this number. Connect again.");

  await connectChannel(
    db,
    actor,
    {
      kind: "whatsapp",
      externalId: number.id,
      accountId: wabaId,
      name: number.verified_name || number.display_phone_number,
      handle: number.display_phone_number,
    },
    token,
    async () => {
      const registered = await graph(`${number.id}/register`, {
        token,
        method: "POST",
        body: { messaging_product: "whatsapp", pin },
      });
      if (!registered.ok) {
        console.error("The number was not registered", registered.error);
        refuse(registerText(registered.error.code, registered.error.message));
      }
      const subscribed = await graph(`${wabaId}/subscribed_apps`, {
        token,
        method: "POST",
      });
      if (!subscribed.ok) {
        console.error("WhatsApp sends no events", subscribed.error);
        refuse(
          `WhatsApp did not let Soroi read the messages: ${subscribed.error.message}`,
        );
      }
    },
  );
}

function registerText(code: number | null, message: string) {
  switch (code) {
    case 133005:
      return "This number has another PIN already. Type that one, or turn off two-step verification in WhatsApp Manager.";
    case 133006:
      return "Verify the number in WhatsApp Manager first, then connect again.";
    case 133008:
    case 133009:
    case 133016:
      return "Too many tries with this number. Wait an hour, then connect again.";
  }
  return `WhatsApp did not register the number: ${message}`;
}
