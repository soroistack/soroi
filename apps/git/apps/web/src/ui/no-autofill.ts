// noAutofill keeps password managers off inputs that never hold credentials, such as search and comment boxes.
export const noAutofill = {
  autoComplete: "off",
  spellCheck: false,
  "data-1p-ignore": "",
  "data-lpignore": "true",
  "data-bwignore": "",
  "data-form-type": "other",
} as const;
