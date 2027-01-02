import { singular, snake, words } from "./words.ts";

const WORDS: Record<string, string> = {
  key: "5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11",
  email: "mari.tamm@example.com",
  phone: "+372 5550 1234",
  first_name: "Mari",
  last_name: "Tamm",
  username: "maritamm",
  company: "Tamm Tools OÜ",
  company_name: "Tamm Tools OÜ",
  contact_name: "Mari Tamm",
  full_name: "Mari Tamm",
  customer_name: "Mari Tamm",
  country_code: "EE",
  country: "Estonia",
  city: "Tallinn",
  postal_code: "10111",
  zip: "10111",
  address: "Pikk 12",
  street: "Pikk 12",
  currency: "EUR",
  locale: "en",
  language: "en",
  token: "{token}",
  password: "{password}",
  slug: "winter-tyres",
  url: "https://example.com/winter-tyres",
  link: "https://example.com/winter-tyres",
  path: "https://example.com/winter-tyres",
  image: "https://example.com/photo.jpg",
  title: "Winter tyres",
  description: "Set of four, used for one winter.",
  message: "Call before the delivery.",
  comment: "Call before the delivery.",
  color: "green",
  code: "AB-1042",
  sku: "AB-1042",
  number: "AB-1042",
  reference: "PO-1042",
  uuid: "5f0c6a52-0d5b-4f0e-9a51-6f1f2f6f0a11",
};

const PERSON = /user|customer|person|author|contact|owner|member|employee|driver/i;

export function exampleOf(type: string, name: string, parent = "", beside: string[] = []): unknown {
  const key = snake(name);
  const has = (...parts: string[]) => parts.some((part) => key.includes(part));
  switch (type) {
    case "integer":
      if (has("count", "quantity", "total")) return 4;
      if (has("year")) return 2027;
      if (key === "page") return 1;
      if (["per_page", "limit", "page_size"].includes(key)) return 25;
      return has("percent") ? 24 : 118;
    case "number":
      if (has("percent", "rate")) return 24;
      return has("count", "quantity", "stock") ? 4 : 42.5;
    case "boolean":
      return true;
    case "date":
      return "2027-01-14";
    case "date and time":
      return "2027-01-14T09:30:00.000Z";
    case "time":
      return "09:30";
    case "email":
      return WORDS.email;
    case "uuid":
      return WORDS.uuid;
    case "ulid":
      return "01jgk3v9x8m2f7q4t6w0y5z1ab";
    case "url":
      return WORDS.url;
    case "file":
      return "@photo.jpg";
    case "any":
      return null;
    default:
      return word(key, parent, beside);
  }
}

function word(name: string, parent: string, beside: string[]): string {
  if (name === "name") {
    if (PERSON.test(parent) || beside.includes("email") || beside.includes("phone")) return "Mari Tamm";
    const thing = words(singular(parent));
    return thing === "" ? "Winter tyres" : `${thing[0]!.toUpperCase()}${thing.slice(1)} name`;
  }
  if (name === "id" || name.endsWith("_id")) return "118";
  if (/(_at|_on|date)$/.test(name)) return "2027-01-14";
  const parts = Object.entries(WORDS);
  const found =
    parts.find(([part]) => name === part || name.endsWith(`_${part}`)) ?? parts.find(([part]) => name.includes(part));
  if (found) return found[1];
  const text = name.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
