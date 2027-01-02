export const ADDRESSES = [
  { box: 1, address: "mari.tamm@gmail.example", mark: "gmail" },
  { box: 2, address: "mari@orchard.example", mark: "orchard" },
] as const;

export type DemoBox = (typeof ADDRESSES)[number]["box"];

export interface DemoMail {
  id: string;
  box: DemoBox;
  from: string;
  subject: string;
  preview: string;
  at: string;
  unread: boolean;
}

export const JUICE: DemoMail = {
  id: "juice",
  box: 2,
  from: "Rain Kask",
  subject: "Apple juice for January",
  preview: "Hi Mari! We would take 200 bottles again. Can you bring them?",
  at: "15:00",
  unread: true,
};

export const DEMO_MAIL: DemoMail[] = [
  {
    id: "sauna",
    box: 1,
    from: "Peeter Mägi",
    subject: "Sauna on Saturday?",
    preview: "I heat it up for six. Bring everyone, and a towel.",
    at: "15:22",
    unread: true,
  },
  JUICE,
  {
    id: "parcel",
    box: 1,
    from: "Omniva",
    subject: "Your parcel is here",
    preview: "It waits in the Telliskivi locker until Tuesday.",
    at: "14:05",
    unread: true,
  },
  {
    id: "bottles",
    box: 2,
    from: "Tiit Vaher",
    subject: "New bottles, 0.75 l",
    preview: "We have 1200 in stock, 0.41 € each.",
    at: "12:40",
    unread: false,
  },
  {
    id: "book",
    box: 1,
    from: "Kati Saar",
    subject: "The January book",
    preview: "My vote goes to the short one this time.",
    at: "10:40",
    unread: false,
  },
  {
    id: "vat",
    box: 2,
    from: "Merit",
    subject: "December VAT return",
    preview: "The return is ready for you to check.",
    at: "9:15",
    unread: false,
  },
];

export const addressMark = (box: DemoBox) =>
  ADDRESSES.find((item) => item.box === box)!.mark;
