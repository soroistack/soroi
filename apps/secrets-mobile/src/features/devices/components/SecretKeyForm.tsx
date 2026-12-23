import { useState } from "react";
import { parseKeyText } from "@soroi/secrets-crypto";
import { StyleSheet, View } from "react-native";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { setSecretKey } from "~/features/vault/vault-state";

/** The other way in: the secret key from the recovery kit, typed once. Dashes and case do not matter. */
export function SecretKeyForm() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    let key: Uint8Array;
    try {
      key = parseKeyText("A1", text);
    } catch {
      return setError(
        "That is not a secret key. It starts with A1- and has 26 characters after it.",
      );
    }
    setBusy(true);
    try {
      await setSecretKey(key);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.form}>
      <Field
        label="Secret key"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(undefined);
        }}
        placeholder="A1-XXXXXX-XXXXXX-XXXXXX-XXXXXX-XX"
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        spellCheck={false}
        error={error}
        hint="In your recovery kit, next to the recovery code."
        onSubmitEditing={() => void submit()}
      />
      <Button
        label="Continue"
        kind="primary"
        busy={busy}
        disabled={!text.trim()}
        onPress={() => void submit()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
});
