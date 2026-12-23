import type { ItemKind } from "@soroi/secrets-crypto";
import { useState } from "react";
import { notificationAsync, NotificationFeedbackType } from "expo-haptics";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EditFieldRow } from "~/features/edit/components/EditFieldRow";
import { withOtpLinks } from "~/features/edit/otp-fields";
import { useItemForm } from "~/features/edit/use-item-form";
import { VaultChips } from "~/features/items/components/VaultChips";
import { isMultiline, KIND_LABELS } from "~/features/items/item";
import { Button } from "~/features/ui/components/Button";
import { Field } from "~/features/ui/components/Field";
import { SectionLabel } from "~/features/ui/components/SectionLabel";
import { Segmented } from "~/features/ui/components/Segmented";
import { TextHeaderButton } from "~/features/ui/components/TextHeaderButton";
import { saveItem, useVault } from "~/features/vault/vault-state";

const KINDS = (["login", "api_key", "env", "note"] as const).map(
  (kind) => [kind, KIND_LABELS[kind]] as const,
);

export function EditItemScreen() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const vault = useVault();
  const existing = id ? vault.items.find((item) => item.id === id) : undefined;
  const editable = vault.vaults.filter((v) => v.canEdit && !v.waiting);
  const [vaultId, setVaultId] = useState(
    existing?.vaultId ?? editable[0]?.id ?? null,
  );
  const form = useItemForm(existing?.data ?? null);
  const [busy, setBusy] = useState(false);
  const isNew = !existing;

  async function save() {
    const data = withOtpLinks(form.toItem(), existing?.data ?? null);
    if (!data)
      return Alert.alert(
        "Not a 2FA setup key",
        "Scan the site's QR code, or paste its setup key or otpauth:// link.",
      );
    if (!data.name)
      return Alert.alert(
        "Give it a name",
        "The name is how you find it later.",
      );
    if (!vaultId)
      return Alert.alert(
        "No vault to save in",
        "You can only read the vaults on this phone.",
      );
    setBusy(true);
    try {
      await saveItem({ vaultId, itemId: existing?.id, data });
      void notificationAsync(NotificationFeedbackType.Success);
      router.back();
    } catch (error) {
      Alert.alert(
        "Could not save",
        error instanceof Error ? error.message : "Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: isNew ? "New item" : "Edit",
          headerLeft: () => (
            <TextHeaderButton label="Cancel" onPress={() => router.back()} />
          ),
          headerRight: () => (
            <TextHeaderButton
              label="Save"
              strong
              busy={busy}
              onPress={() => void save()}
            />
          ),
        }}
      />
      <KeyboardAwareScrollView
        contentContainerStyle={[
          styles.screen,
          { paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        {isNew ? (
          <Segmented<ItemKind>
            options={KINDS}
            value={form.kind}
            onChange={form.setKind}
          />
        ) : null}
        {isNew && editable.length > 1 ? (
          <View style={styles.bleed}>
            <VaultChips
              vaults={editable}
              value={vaultId}
              onChange={(next) => next && setVaultId(next)}
            />
          </View>
        ) : null}

        <Field
          label="Name"
          value={form.name}
          onChangeText={form.setName}
          autoFocus={isNew}
          placeholder="GitHub"
        />
        {form.kind === "login" ? (
          <Field
            label="Username"
            value={form.username}
            onChangeText={form.setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
            keyboardType="email-address"
          />
        ) : null}

        {form.fields.map((field) => (
          <EditFieldRow
            key={field.id}
            field={field}
            multiline={isMultiline(form.kind, field)}
            onChange={(patch) => form.setField(field.id, patch)}
            onRemove={() => form.removeField(field.id)}
          />
        ))}
        <View style={styles.row}>
          <Button
            label="Add field"
            grow
            onPress={() => form.addField("secret", "Secret")}
          />
          {form.fields.some((field) => field.type === "totp") ? null : (
            <Button
              label="Add one-time code"
              grow
              onPress={() => form.addField("totp", "One-time code")}
            />
          )}
        </View>

        {form.kind === "login" || form.kind === "api_key" ? (
          <View style={styles.group}>
            <SectionLabel label="Sites" />
            {form.urls.map((url, index) => (
              <Field
                key={index}
                value={url}
                onChangeText={(value) =>
                  form.setUrls(
                    form.urls.map((u, i) => (i === index ? value : u)),
                  )
                }
                placeholder="https://github.com"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
            ))}
            <Button
              label="Add site"
              onPress={() => form.setUrls([...form.urls, ""])}
            />
          </View>
        ) : null}

        <Field
          label="Notes"
          value={form.notes}
          onChangeText={form.setNotes}
          multiline
          style={styles.notes}
        />
        <Field
          label="Tags"
          value={form.tags}
          onChangeText={form.setTags}
          placeholder="work, billing"
          autoCapitalize="none"
          hint="Separate tags with commas."
        />
      </KeyboardAwareScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 12 },
  bleed: { marginHorizontal: -16 },
  row: { flexDirection: "row", gap: 8 },
  group: { gap: 8 },
  notes: { minHeight: 96, paddingTop: 10, textAlignVertical: "top" },
});
