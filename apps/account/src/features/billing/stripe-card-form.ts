import type { CardFormSecrets } from "~/features/billing/billing";

type StripeElement = {
  mount: (node: HTMLElement) => void;
  unmount: () => void;
};
type StripeElements = {
  create: (type: "address" | "payment", options: object) => StripeElement;
};
type StripeJs = {
  elements: (options: object) => StripeElements;
  confirmSetup: (options: {
    elements: StripeElements;
    redirect: "if_required";
  }) => Promise<{ error?: { message?: string } }>;
};

declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeJs;
  }
}

const STRIPE_JS_URL = "https://js.stripe.com/endive/stripe.js";

function loadStripeJs() {
  return new Promise<void>((resolve, reject) => {
    if (window.Stripe) return resolve();
    const script = document.createElement("script");
    script.src = STRIPE_JS_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Stripe.js did not load."));
    };
    document.head.append(script);
  });
}

function appearance() {
  const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  return {
    theme: dark ? "night" : "stripe",
    variables: {
      borderRadius: "10px",
      ...(dark
        ? {
            colorPrimary: "#d4e0eb",
            colorBackground: "#15222e",
            colorText: "#e7f0f5",
          }
        : {
            colorPrimary: "#283347",
            colorBackground: "#ffffff",
            colorText: "#121a2b",
          }),
    },
  };
}

export async function openStripeCardForm({
  clientSecret,
  publishableKey,
}: CardFormSecrets) {
  await loadStripeJs();
  if (!window.Stripe) throw new Error("Stripe.js did not start.");
  const stripe = window.Stripe(publishableKey);
  const elements = stripe.elements({ clientSecret, appearance: appearance() });
  return {
    address: elements.create("address", { mode: "billing" }),
    payment: elements.create("payment", {}),
    confirm: () => stripe.confirmSetup({ elements, redirect: "if_required" }),
  };
}

export type StripeCardForm = Awaited<ReturnType<typeof openStripeCardForm>>;
