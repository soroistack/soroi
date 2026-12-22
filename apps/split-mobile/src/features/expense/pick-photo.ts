import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import { Alert, Linking } from "react-native";
import { MAX_PHOTO_MB, MAX_PHOTO_TEXT } from "~/features/entries/photo-limits";

// Half quality keeps small print readable and a photo at one or two megabytes.
const OPTIONS = {
  mediaTypes: "images" as const,
  quality: 0.5,
  base64: true,
};

async function cameraAllowed() {
  const { granted } = await requestCameraPermissionsAsync();
  if (!granted)
    Alert.alert(
      "Split cannot use the camera",
      "Allow the camera in the phone's settings, or choose a photo.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Open settings", onPress: () => void Linking.openSettings() },
      ],
    );
  return granted;
}

/** A photo from the camera or the library as a data URI. null when the person picks none. */
export async function pickPhoto(from: "camera" | "library") {
  if (from === "camera" && !(await cameraAllowed())) return null;
  // Android 9 and older refuse the camera without storage access, which Split does not ask for.
  const result = await (
    from === "camera"
      ? launchCameraAsync(OPTIONS)
      : launchImageLibraryAsync(OPTIONS)
  ).catch(() => {
    Alert.alert(
      "Could not get the photo",
      from === "camera"
        ? "The camera did not open. Take the photo with the camera app and choose it here."
        : "Try again, or choose another photo.",
    );
    return null;
  });
  const base64 = result?.assets?.[0]?.base64;
  if (!base64) return null;
  // The picker gives JPEG data. The server looks at the bytes, not at this type.
  const photo = `data:image/jpeg;base64,${base64}`;
  if (photo.length <= MAX_PHOTO_TEXT) return photo;
  Alert.alert(
    "The photo is too big",
    `A receipt photo can have at most ${MAX_PHOTO_MB} MB.`,
  );
  return null;
}
