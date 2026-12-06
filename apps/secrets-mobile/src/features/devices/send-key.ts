import type { PairOffer } from "~/features/devices/pair";
import { e2e } from "~/features/api/e2e";
import { sealPairBox } from "~/features/devices/pair";
import { loadSecretKey } from "~/features/unlock/secure";

/** Seals this phone's secret key to the new device's one-time key and posts it (SPEC.md "Devices", step 2). */
export async function sendSecretKey(offer: PairOffer) {
  const secretKey = await loadSecretKey();
  if (!secretKey) throw new Error("This phone has no secret key.");
  await e2e.pair({
    deviceId: offer.deviceId,
    box: sealPairBox(offer, secretKey),
  });
}
