import { Packer } from "docx";
import { docToDocx } from "~/features/documents/docx-export";
import { lease, LEASE_NAME } from "~/features/landing/demo-lease";

export async function leaseFile() {
  const word = await docToDocx(lease, {
    title: LEASE_NAME,
    pageSize: "a4",
    loadImage: () => Promise.resolve(null),
  });
  return new File([await Packer.toBlob(word)], LEASE_NAME);
}
