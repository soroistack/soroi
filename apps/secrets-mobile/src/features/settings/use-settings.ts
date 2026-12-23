import { useCallback, useEffect, useState } from "react";
import { hasHardwareAsync, isEnrolledAsync } from "expo-local-authentication";
import { AppState } from "react-native";
import {
  autofillOn,
  biometricsOn,
  setAutofill,
  setBiometrics,
} from "~/features/vault/vault-state";

import { secretsNative } from "../../../modules/secrets-native";

/** The phone's own switches. The system autofill state is read again when the person comes back from Settings. */
export function useSettings() {
  const [biometrics, setBiometricsState] = useState(false);
  const [biometricsAvailable, setAvailable] = useState(false);
  const [autofill, setAutofillState] = useState(false);
  const [systemAutofill, setSystemAutofill] = useState(false);

  const read = useCallback(async () => {
    setAvailable((await hasHardwareAsync()) && (await isEnrolledAsync()));
    setBiometricsState(await biometricsOn());
    setAutofillState(await autofillOn());
    setSystemAutofill(
      (await secretsNative?.autofillEnabled().catch(() => false)) ?? false,
    );
  }, []);

  useEffect(() => {
    void read();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") void read();
    });
    return () => sub.remove();
  }, [read]);

  return {
    biometrics,
    biometricsAvailable,
    autofill,
    systemAutofill,
    async toggleBiometrics(on: boolean) {
      setBiometricsState(on);
      await setBiometrics(on);
    },
    async toggleAutofill(on: boolean) {
      setAutofillState(on);
      try {
        await setAutofill(on);
      } catch {
        // Needs a screen lock with biometrics. Without it the hardware key cannot exist.
        setAutofillState(false);
        await setAutofill(false).catch(() => undefined);
      }
    },
  };
}
