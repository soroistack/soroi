function parts(name: string): string[] {
  return name.split(/[^\p{L}\p{N}]+|(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/u).filter((part) => part !== "");
}

export function snake(name: string): string {
  return parts(name).join("_").toLowerCase();
}

export function words(name: string): string {
  return parts(name)
    .map((part) => (part.length > 1 && part === part.toUpperCase() ? part : part.toLowerCase()))
    .join(" ");
}

export function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function headline(name: string): string {
  return words(name).split(" ").map(sentence).join(" ");
}

export function singular(name: string): string {
  if (/people$/i.test(name)) return name.replace(/eople$/, "erson");
  if (/ies$/i.test(name)) return `${name.slice(0, -3)}y`;
  if (/(s|x|z|ch|sh)es$/i.test(name)) return name.slice(0, -2);
  return /[^su]s$/i.test(name) ? name.slice(0, -1) : name;
}

export function plural(name: string): string {
  if (singular(name) !== name) return name;
  if (/person$/i.test(name)) return name.replace(/erson$/, "eople");
  if (/[^aeiou]y$/i.test(name)) return `${name.slice(0, -1)}ies`;
  return /(s|x|z|ch|sh)$/i.test(name) ? `${name}es` : `${name}s`;
}
