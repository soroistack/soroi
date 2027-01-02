import { useState } from "react";
import { sendFeedback } from "@soroi/phone-report";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, useColors } from "~/features/theme/theme";
import { PressScale } from "~/features/ui/components/PressScale";

const answers = {
  sending: "Sending",
  sent: "Thank you. The Soroi team got it.",
  failed: "It did not go through. Your text is still here, so try again later.",
};

export function FeedbackForm() {
  const colors = useColors();
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [state, setState] = useState<keyof typeof answers | null>(null);
  const disabled = !message.trim() || state === "sending";

  async function send(kind: "bug" | "idea") {
    setState("sending");
    const sent = await sendFeedback({ kind, message, email });
    if (sent) setMessage("");
    setState(sent ? "sent" : "failed");
  }

  const input = [
    styles.input,
    { color: colors.fg, backgroundColor: colors.raised },
  ];
  const button = [
    styles.button,
    { backgroundColor: colors.raised, opacity: disabled ? 0.5 : 1 },
  ];
  const label = [styles.label, { color: colors.fg }];

  return (
    <View style={styles.form}>
      <TextInput
        multiline
        value={message}
        onChangeText={setMessage}
        accessibilityLabel="Your feedback"
        placeholder="What went wrong, or what should change?"
        placeholderTextColor={colors.fgSubtle}
        style={[input, styles.message]}
      />
      <TextInput
        value={email}
        onChangeText={setEmail}
        accessibilityLabel="Your e-mail"
        placeholder="Your e-mail, if you want an answer"
        placeholderTextColor={colors.fgSubtle}
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect={false}
        keyboardType="email-address"
        style={input}
      />
      <View style={styles.buttons}>
        <PressScale
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => void send("bug")}
          style={button}
        >
          <Text style={label}>Report a bug</Text>
        </PressScale>
        <PressScale
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => void send("idea")}
          style={button}
        >
          <Text style={label}>Share an idea</Text>
        </PressScale>
      </View>
      {state ? (
        <Text style={[styles.answer, { color: colors.fgMuted }]}>
          {answers[state]}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  input: {
    minHeight: 44,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontFamily: fonts.body,
    fontSize: 16,
  },
  message: { minHeight: 96, paddingVertical: 11, textAlignVertical: "top" },
  buttons: { flexDirection: "row", gap: 10 },
  button: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: fonts.semibold, fontSize: 15 },
  answer: { fontFamily: fonts.body, fontSize: 14 },
});
