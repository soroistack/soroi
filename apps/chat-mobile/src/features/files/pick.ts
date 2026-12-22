import type { ImagePickerAsset } from "expo-image-picker";
import type { PickedFile } from "~/features/chat/types";
import { getDocumentAsync } from "expo-document-picker";
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  UIImagePickerPreferredAssetRepresentationMode,
} from "expo-image-picker";
import { MAX_FILES } from "~/features/files/file-kind";

function fromAsset(asset: ImagePickerAsset): PickedFile {
  const type =
    asset.mimeType ?? (asset.type === "video" ? "video/mp4" : "image/jpeg");
  return {
    uri: asset.uri,
    name: asset.fileName ?? `photo.${type.split("/")[1]}`,
    type,
    size: asset.fileSize ?? 0,
    width: asset.width || null,
    height: asset.height || null,
  };
}

export async function pickPhotos(): Promise<PickedFile[]> {
  const result = await launchImageLibraryAsync({
    mediaTypes: ["images", "videos"],
    allowsMultipleSelection: true,
    selectionLimit: MAX_FILES,
    // iPhone photos come as JPEG. The server shows no HEIC.
    preferredAssetRepresentationMode:
      UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  return result.canceled ? [] : result.assets.map(fromAsset);
}

export async function takePhoto(): Promise<PickedFile[]> {
  const { granted } = await requestCameraPermissionsAsync();
  if (!granted)
    throw new Error("Allow the camera for Chat in the phone's settings.");
  const result = await launchCameraAsync({ mediaTypes: ["images"] });
  return result.canceled ? [] : result.assets.map(fromAsset);
}

export async function pickFiles(): Promise<PickedFile[]> {
  const result = await getDocumentAsync({ multiple: true });
  if (result.canceled) return [];
  return result.assets.map((asset) => ({
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType ?? "application/octet-stream",
    size: asset.size ?? 0,
    width: null,
    height: null,
  }));
}
