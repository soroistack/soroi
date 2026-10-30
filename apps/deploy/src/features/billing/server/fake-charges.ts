import type {
  ChargeGateway,
  ChargeRequest,
  ChargeResult,
} from "~/features/billing/server/stripe";

interface FakeIntent {
  id: string;
  request: ChargeRequest;
  status: ChargeResult["status"];
  refunded: boolean;
}

// One-off charges without Stripe: for tests, and for development with the test card.
// Tests make the bank ask for 3-D Secure with requireAuthentication, or decline with declineNext.
export function createFakeChargeGateway() {
  const intents = new Map<string, FakeIntent>();
  const byKey = new Map<string, string>();
  const refunds: { paymentIntentId: string; amountCents: number }[] = [];
  const state = {
    requireAuthentication: false,
    declineNext: false,
    failRefund: false,
  };

  function result(intent: FakeIntent): ChargeResult {
    return {
      id: intent.id,
      status: intent.status,
      amountCents: intent.request.amountCents,
      clientSecret:
        intent.status === "requires_action" ? `${intent.id}_secret` : null,
      failureMessage:
        intent.status === "failed" ? "The card was declined." : null,
    };
  }

  function find(id: string) {
    const intent = intents.get(id);
    if (!intent) throw new Error(`No fake PaymentIntent ${id}.`);
    return intent;
  }

  const gateway: ChargeGateway = {
    chargeOnce: (request) => {
      const known = byKey.get(request.idempotencyKey);
      if (known) return Promise.resolve(result(find(known)));
      const id = `pi_fake_${intents.size + 1}`;
      let status: ChargeResult["status"];
      if (state.declineNext) {
        state.declineNext = false;
        status = "failed";
      } else if (state.requireAuthentication) {
        status = "requires_action";
      } else {
        status =
          request.mode === "authorize_on_session"
            ? "requires_capture"
            : "succeeded";
      }
      const intent: FakeIntent = { id, request, status, refunded: false };
      intents.set(id, intent);
      byKey.set(request.idempotencyKey, id);
      const charged = result(intent);
      // Off session, Stripe declines instead of waiting for 3-D Secure.
      if (
        status === "requires_action" &&
        request.mode === "charge_off_session"
      ) {
        intent.status = "failed";
        return Promise.resolve({
          ...charged,
          status: "requires_action",
          clientSecret: null,
          failureMessage:
            "Your bank wants to confirm this payment. Make the purchase in Orbit, where you can confirm it.",
        });
      }
      return Promise.resolve(charged);
    },
    getCharge: (id) => Promise.resolve(result(find(id))),
    captureCharge: (id) => {
      const intent = find(id);
      if (intent.status === "requires_capture") intent.status = "succeeded";
      return Promise.resolve(result(intent));
    },
    cancelCharge: (id) => {
      const intent = find(id);
      if (intent.status !== "succeeded") intent.status = "canceled";
      return Promise.resolve();
    },
    refundCharge: ({ paymentIntentId }) => {
      if (state.failRefund) {
        state.failRefund = false;
        return Promise.reject(new Error("Fake refund failed."));
      }
      const intent = find(paymentIntentId);
      if (!intent.refunded) {
        intent.refunded = true;
        refunds.push({
          paymentIntentId,
          amountCents: intent.request.amountCents,
        });
      }
      return Promise.resolve({
        id: `re_${paymentIntentId}`,
        status: "succeeded",
      });
    },
  };

  return {
    gateway,
    intents,
    refunds,
    // What the browser does after 3-D Secure: the authorization stands.
    completeAuthentication: (id: string) => {
      const intent = find(id);
      if (intent.status === "requires_action") {
        intent.status =
          intent.request.mode === "authorize_on_session"
            ? "requires_capture"
            : "succeeded";
      }
    },
    captured: () =>
      [...intents.values()].filter((intent) => intent.status === "succeeded"),
    setRequireAuthentication: (on: boolean) => {
      state.requireAuthentication = on;
    },
    declineNext: () => {
      state.declineNext = true;
    },
    failNextRefund: () => {
      state.failRefund = true;
    },
  };
}

export type FakeChargeGateway = ReturnType<typeof createFakeChargeGateway>;
