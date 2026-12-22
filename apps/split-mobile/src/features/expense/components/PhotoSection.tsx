import type { ExpenseForm } from "~/features/expense/use-expense-form";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useReceiptPhoto } from "~/features/api/queries";
import { PhotoViewer } from "~/features/expense/components/PhotoViewer";
import { pickPhoto } from "~/features/expense/pick-photo";
import { fonts, radius, useColors } from "~/features/theme/theme";
import { Button } from "~/features/ui/components/Button";
import { TextButton } from "~/features/ui/components/TextButton";

/** The photo of the receipt. It is saved together with the expense. */
export function PhotoSection({
  form,
  receiptId,
}: {
  form: ExpenseForm;
  receiptId: string | null;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const kept = form.photo === undefined ? receiptId : null;
  const saved = useReceiptPhoto(kept);
  const photo = form.photo ?? (kept ? saved.data : null);

  async function pick(from: "camera" | "library") {
    const picked = await pickPhoto(from);
    if (picked) form.setPhoto(picked);
  }

  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: colors.fgMuted }]}>
          Receipt photo
        </Text>
        {form.photo || kept ? (
          <TextButton label="Remove" onPress={() => form.setPhoto(null)} />
        ) : null}
      </View>
      {form.photo || kept ? (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="Open the receipt photo"
          disabled={!photo}
          onPress={() => setOpen(true)}
          style={[styles.photo, { backgroundColor: colors.surface }]}
        >
          {photo ? (
            <Image
              source={{ uri: photo }}
              resizeMode="cover"
              style={styles.image}
            />
          ) : (
            <Text style={[styles.note, { color: colors.fgSubtle }]}>
              {saved.error ? saved.error.message : "Loading the photo…"}
            </Text>
          )}
        </Pressable>
      ) : (
        <View style={styles.actions}>
          <Button
            label="Take a photo"
            grow
            onPress={() => void pick("camera")}
          />
          <Button
            label="Choose a photo"
            grow
            onPress={() => void pick("library")}
          />
        </View>
      )}
      {open && photo ? (
        <PhotoViewer uri={photo} onClose={() => setOpen(false)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: { fontFamily: fonts.medium, fontSize: 13 },
  photo: {
    height: 180,
    borderRadius: radius.panel,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  image: { width: "100%", height: "100%" },
  note: { fontFamily: fonts.body, fontSize: 13 },
  actions: { flexDirection: "row", gap: 10 },
});
