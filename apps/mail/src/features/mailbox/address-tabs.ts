import type { KeyId } from "~/features/shortcuts/keys";
import { ALL_BOXES } from "~/features/mailbox/box-name";

export interface OwnAddress {
  box: number;
  address: string;
  unread: number;
}

export interface AddressTab {
  box: number;
  name: string;
  unread: number;
  key: KeyId;
}

export function addressTabs(boxes: OwnAddress[]): AddressTab[] {
  const own = boxes.map(({ box, address, unread }) => ({
    box,
    name: address,
    unread,
  }));
  const all = {
    box: ALL_BOXES,
    name: "All",
    unread: own.reduce((sum, item) => sum + item.unread, 0),
  };
  return (own.length > 1 ? [all, ...own] : own).map((item, index) => ({
    ...item,
    key: `tab${index + 1}` as KeyId,
  }));
}

export function addressMark(address: string, all: string[]) {
  const name = (item: string) => item.split("@")[0]!;
  const place = (item: string) => item.split("@")[1]?.split(".")[0] ?? item;
  const alone = (part: (item: string) => string) =>
    all.filter((item) => part(item) === part(address)).length === 1;
  if (alone(place)) return place(address);
  return alone(name) ? name(address) : address;
}
