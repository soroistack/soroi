import { useEffect, useState } from "react";
import { newKeypair } from "@soroi/secrets-crypto";
import { e2e } from "~/features/api/e2e";
import { ensureDevice } from "~/features/devices/device";
import { newCode, openPairBox, pairUrl } from "~/features/devices/pair";
import { setSecretKey } from "~/features/vault/vault-state";

const POLL_MS = 2500;

/**
 * The new-device half of SPEC.md "Adding a device by QR": shows a one-time key and code, then polls
 * until a trusted device has sealed the secret key to it.
 */
export function usePairing() {
  const [offer, setOffer] = useState<{ url: string; code: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ephemeral = newKeypair();
    const code = newCode();

    async function start() {
      let deviceId: string;
      try {
        deviceId = await ensureDevice();
      } catch (e) {
        if (!stopped)
          setError(
            e instanceof Error ? e.message : "No answer from the server.",
          );
        if (!stopped) timer = setTimeout(() => void start(), POLL_MS * 2);
        return;
      }
      if (stopped) return;
      setOffer({
        url: pairUrl({ deviceId, publicKey: ephemeral.publicKey, code }),
        code,
      });
      const poll = async () => {
        if (stopped) return;
        try {
          const result = await e2e.pairResult(deviceId);
          if (result?.box) {
            await setSecretKey(openPairBox(ephemeral, deviceId, result.box));
            return;
          }
          setError(null);
        } catch (e) {
          setError(
            e instanceof Error ? e.message : "No answer from the server.",
          );
        }
        timer = setTimeout(() => void poll(), POLL_MS);
      };
      void poll();
    }

    void start();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return { offer, error };
}
