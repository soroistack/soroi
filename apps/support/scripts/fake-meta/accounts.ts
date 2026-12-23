export type FakeKind = "messenger" | "instagram" | "whatsapp";

export const PAGES = [
  {
    id: "104882716630912",
    name: "Kask & Tamm Coffee",
    instagram: {
      id: "17841405822304914",
      username: "kaskjatamm",
      name: "Kask & Tamm Coffee",
    },
  },
  { id: "112004558871203", name: "Kask & Tamm Roastery", instagram: null },
];

export const WABA_ID = "215589313241560";
export const PHONE = {
  id: "779418925277868",
  display_phone_number: "+372 5550 0142",
  verified_name: "Kask & Tamm Coffee",
};

export type FakeCustomer = {
  kind: FakeKind;
  // PSID, IGSID or business-scoped user id: another one per business.
  id: string;
  name: string;
  username?: string;
  phone?: string;
  // Meta refuses messages to this person.
  blocked?: boolean;
};

export const CUSTOMERS: FakeCustomer[] = [
  { kind: "messenger", id: "25401177823094", name: "Liis Rebane" },
  { kind: "messenger", id: "25401190015526", name: "Toomas Lepik" },
  { kind: "messenger", id: "25401203377418", name: "Ene Ploom", blocked: true },
  {
    kind: "instagram",
    id: "1784630071925513",
    name: "Hanna Vaher",
    username: "hanna.brews",
  },
  {
    kind: "instagram",
    id: "1784630099417204",
    name: "Oskar Pihl",
    username: "oskarpihl",
  },
  {
    kind: "whatsapp",
    id: "EE.13491208655302741918",
    name: "Anu Mets",
    phone: "37255500177",
  },
  // People with a WhatsApp username hide their number.
  {
    kind: "whatsapp",
    id: "EE.20817734410956623471",
    name: "Karl Oja",
    username: "karloja",
  },
  {
    kind: "whatsapp",
    id: "EE.30455120987712345506",
    name: "Siim Rand",
    phone: "37255500188",
    blocked: true,
  },
];
