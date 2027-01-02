import { randomUUID } from "node:crypto";
import type {
  PurchaseInvoice,
  PurchaseRequest,
  PurchaseResult,
} from "@soroi/suite/billing";
import type { ChargeGateway } from "~/features/billing/server/account-client";

type Pay = Omit<Extract<PurchaseRequest, { type: "pay" }>, "type">;

interface FakePurchase {
  id: string;
  request: Pay;
  status: "unpaid" | "paid" | "requires_action" | "void";
  creditNoteId: string | null;
}

const FAKE_VAT_PCT = 24;

export function createFakeChargeGateway() {
  const purchases: FakePurchase[] = [];
  const state = {
    requireAuthentication: false,
    declineNext: false,
    loseNextAnswer: false,
    failRefund: false,
    missingTaxLocation: false,
    missingCard: false,
  };

  function toInvoice(purchase: FakePurchase): PurchaseInvoice {
    const { netCents, session } = purchase.request;
    const taxCents = Math.round((netCents * FAKE_VAT_PCT) / 100);
    return {
      id: purchase.id,
      netCents,
      taxCents,
      totalCents: netCents + taxCents,
      clientSecret:
        purchase.status === "requires_action" && session === "on_session"
          ? `${purchase.id}_secret`
          : null,
    };
  }

  function findByKey(key: string) {
    return purchases.find(
      (purchase) => purchase.request.key === key && purchase.status !== "void",
    );
  }

  function find(id: string) {
    const purchase = purchases.find((entry) => entry.id === id);
    if (!purchase) throw new Error(`No fake purchase ${id}.`);
    return purchase;
  }

  function attempt(request: Pay): PurchaseResult {
    if (state.missingCard) {
      return {
        ok: false,
        reason: "no_card",
        message: "Add a card in Soroi Account first, under Billing.",
        invoice: null,
      };
    }
    if (state.missingTaxLocation) {
      return {
        ok: false,
        reason: "no_billing_address",
        message: "VAT needs your billing address.",
        invoice: null,
      };
    }
    let purchase = findByKey(request.key);
    if (!purchase) {
      purchase = {
        id: randomUUID(),
        request,
        status: "unpaid",
        creditNoteId: null,
      };
      purchases.push(purchase);
    }
    purchase.request = request;
    if (purchase.status === "paid") {
      return { ok: true, invoice: toInvoice(purchase) };
    }
    const offSession = request.session === "off_session";
    if (state.declineNext) {
      state.declineNext = false;
      const invoice = toInvoice(purchase);
      if (offSession) purchase.status = "void";
      return {
        ok: false,
        reason: "declined",
        message: "The card was declined.",
        invoice,
      };
    }
    if (state.requireAuthentication) {
      purchase.status = "requires_action";
      const invoice = toInvoice(purchase);
      if (offSession) purchase.status = "void";
      return {
        ok: false,
        reason: "needs_authentication",
        message: "Your bank wants to confirm this payment.",
        invoice,
      };
    }
    purchase.status = "paid";
    return { ok: true, invoice: toInvoice(purchase) };
  }

  const gateway: ChargeGateway = {
    pay: (request) => {
      const result = attempt(request);
      if (state.loseNextAnswer) {
        state.loseNextAnswer = false;
        return Promise.reject(new Error("Fake: the answer got lost."));
      }
      return Promise.resolve(result);
    },
    void: ({ key }) => {
      const purchase = findByKey(key);
      if (purchase?.status === "paid") {
        return Promise.resolve({ status: "paid", invoiceId: purchase.id });
      }
      if (purchase) purchase.status = "void";
      return Promise.resolve({ status: "void" });
    },
    refund: ({ invoiceId }) => {
      if (state.failRefund) {
        state.failRefund = false;
        return Promise.reject(new Error("Fake: the refund failed."));
      }
      const purchase = find(invoiceId);
      if (purchase.status !== "paid") {
        return Promise.reject(new Error("Fake: the invoice is not paid."));
      }
      purchase.creditNoteId ??= `cn_${invoiceId}`;
      return Promise.resolve({ creditNoteId: purchase.creditNoteId });
    },
  };

  return {
    gateway,
    purchases,
    paid: () => purchases.filter((purchase) => purchase.status === "paid"),
    refunded: () =>
      purchases.filter((purchase) => purchase.creditNoteId !== null),
    completeAuthentication: (id: string) => {
      const purchase = find(id);
      if (purchase.status === "requires_action") purchase.status = "paid";
    },
    setRequireAuthentication: (on: boolean) => {
      state.requireAuthentication = on;
    },
    setMissingTaxLocation: (on: boolean) => {
      state.missingTaxLocation = on;
    },
    setMissingCard: (on: boolean) => {
      state.missingCard = on;
    },
    declineNext: () => {
      state.declineNext = true;
    },
    loseNextAnswer: () => {
      state.loseNextAnswer = true;
    },
    failNextRefund: () => {
      state.failRefund = true;
    },
  };
}

export type FakeChargeGateway = ReturnType<typeof createFakeChargeGateway>;
