// A text field of a submitted form. Missing fields and file inputs give "".
export function formText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}
