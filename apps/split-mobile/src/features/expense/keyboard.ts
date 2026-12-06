import { Platform } from "react-native";

// "+" adds up a receipt. iOS has it on this keyboard; Android's phone pad has + and the decimal point.
export const AMOUNT_KEYBOARD =
  Platform.OS === "ios" ? "numbers-and-punctuation" : "phone-pad";
