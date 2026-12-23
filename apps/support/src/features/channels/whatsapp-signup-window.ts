import type { WhatsAppSetup } from "~/features/channels/server/whatsapp-signup";

type FacebookSdk = {
  init(options: Record<string, unknown>): void;
  login(
    done: (answer: { authResponse: { code?: string } | null }) => void,
    options: Record<string, unknown>,
  ): void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

/** Loads Meta's script. Only the WhatsApp dialog needs it, so no other page of Support talks to Meta. */
export function loadFacebookSdk(setup: WhatsAppSetup) {
  return new Promise<true>((resolve, reject) => {
    if (window.FB) return resolve(true);
    window.fbAsyncInit = () => {
      window.FB!.init({
        appId: setup.appId,
        autoLogAppEvents: false,
        xfbml: false,
        version: setup.version,
      });
      resolve(true);
    };
    const script = document.createElement("script");
    script.src = setup.sdkUrl;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => {
      script.remove();
      reject(
        new Error(
          "Meta's script did not load. Turn off the ad blocker for this page and try again.",
        ),
      );
    };
    document.body.append(script);
  });
}

function fromMeta(origin: string, setup: WhatsAppSetup) {
  if (origin === setup.fakeOrigin) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    return (
      protocol === "https:" &&
      (hostname === "facebook.com" || hostname.endsWith(".facebook.com"))
    );
  } catch {
    return false;
  }
}

type Numbers = { wabaId: string; phoneNumberId: string };

/**
 * Opens Meta's signup window. The login code comes to the callback and the picked number in a
 * window message, in any order. Null when the person closed the window.
 */
export async function openWhatsAppSignup(setup: WhatsAppSetup) {
  let numbers: Numbers | null = null;
  const listen = (event: MessageEvent<unknown>) => {
    if (!fromMeta(event.origin, setup) || typeof event.data !== "string")
      return;
    try {
      const { type, data } = JSON.parse(event.data) as {
        type?: string;
        data?: { waba_id?: string; phone_number_id?: string };
      };
      if (type !== "WA_EMBEDDED_SIGNUP") return;
      if (data?.waba_id && data.phone_number_id)
        numbers = {
          wabaId: data.waba_id,
          phoneNumberId: data.phone_number_id,
        };
    } catch {
      // Meta's script sends other texts to the page too.
    }
  };
  window.addEventListener("message", listen);
  try {
    const code = await new Promise<string | null>((resolve) =>
      window.FB!.login((answer) => resolve(answer.authResponse?.code ?? null), {
        config_id: setup.configId,
        response_type: "code",
        override_default_response_type: true,
        extras: { setup: {} },
      }),
    );
    if (!code) return null;
    for (let wait = 0; !numbers && wait < 20; wait++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    if (!numbers)
      throw new Error("Meta did not say which number you picked. Try again.");
    return { code, ...(numbers as Numbers) };
  } finally {
    window.removeEventListener("message", listen);
  }
}
