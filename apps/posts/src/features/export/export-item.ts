import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { Format } from "~/features/export/formats";

export interface ExportItem {
  key: string;
  fileName: string;
  spec: DesignSpec;
  copy: CopyInput;
  format: Format;
}

// One PNG per size and copy. A zip groups them in a folder per channel.
export function exportItems(input: {
  slug: string;
  spec: DesignSpec;
  copies: CopyInput[];
  formats: Format[];
  folders: boolean;
}): ExportItem[] {
  return input.formats.flatMap((format) =>
    input.copies.map((copy, i) => {
      const suffix = input.copies.length > 1 ? `-copy-${i + 1}` : "";
      const name = `${input.slug}-${format.id}${suffix}.png`;
      return {
        key: `${format.id}:${i}`,
        fileName: input.folders ? `${format.channel}/${name}` : name,
        spec: input.spec,
        copy,
        format,
      };
    }),
  );
}
