const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

// The workspace's word for a result in every form the UI needs, e.g. "booking" and "Bookings".
export function resultWords(name: string) {
  const many = /[^aeiou]y$/.test(name)
    ? `${name.slice(0, -1)}ies`
    : /(s|x|ch|sh)$/.test(name)
      ? `${name}es`
      : `${name}s`;
  return { one: name, many, One: capital(name), Many: capital(many) };
}
