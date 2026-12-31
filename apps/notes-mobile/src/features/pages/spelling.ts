import { Platform } from "react-native";

export const noSpellingMenu =
  Platform.OS === "android" ? { autoCorrect: false } : { spellCheck: false };
