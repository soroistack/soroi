import type { AttachItem } from "@soroi/suite";
import type { AttachmentView } from "~/features/messages/server/service";
import { appUrl } from "@soroi/suite";
import { copyFromFiles } from "@soroi/ui";
import { isImageType } from "~/features/files/file-kind";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

/** The image in Soroi Files, for the preview before the message is sent. Null for other files. */
export function filesPreview(item: AttachItem) {
  return isImageType(item.mime)
    ? appUrl("files", SOROI_DOMAIN, `/api/content/${item.id}`)
    : null;
}

// The browser loads the preview anyway, so it also measures the image, as for an upload.
async function imageSize(url: string | null) {
  if (!url) return { width: null, height: null };
  const image = new Image();
  image.src = url;
  await image.decode().catch(() => undefined);
  return {
    width: image.naturalWidth || null,
    height: image.naturalHeight || null,
  };
}

/** Asks the server to copy a file from Soroi Files for a message in this channel. */
export async function attachFile(channelId: string, item: AttachItem) {
  const size = await imageSize(filesPreview(item));
  return copyFromFiles<AttachmentView>({
    fileId: item.id,
    channelId,
    ...size,
  });
}
