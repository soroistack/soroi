export interface MailQuery {
  words: string[];
  from: string[];
  to: string[];
  subject: string[];
  label: string[];
  hasFile: boolean;
  before: Date | null;
  after: Date | null;
}

export function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function day(value: string) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00Z`)
    : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function parseQuery(text: string): MailQuery {
  const query: MailQuery = {
    words: [],
    from: [],
    to: [],
    subject: [],
    label: [],
    hasFile: false,
    before: null,
    after: null,
  };
  for (const [part, name, quoted, plain] of text.matchAll(
    /(?:(from|to|subject|label|has|before|after):)?(?:"([^"]*)"|(\S+))/gi,
  )) {
    const value = fold(quoted ?? plain ?? "").trim();
    if (!value) continue;
    const field = name?.toLowerCase();
    if (
      field === "from" ||
      field === "to" ||
      field === "subject" ||
      field === "label"
    )
      query[field].push(value);
    else if (field === "has" && value === "attachment") query.hasFile = true;
    else if ((field === "before" || field === "after") && day(value))
      query[field] = day(value);
    else query.words.push(field ? fold(part) : value);
  }
  return query;
}
