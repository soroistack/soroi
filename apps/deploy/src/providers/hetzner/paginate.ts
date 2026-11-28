export const MAX_PER_PAGE = 50;

export interface PageQuery {
  page: number;
  per_page: number;
}

interface PaginatedBody {
  meta?: { pagination: { page: number; next_page: number | null } };
}

// Follows meta.pagination.next_page. Hetzner removes the Link header on 1 April 2027, so it is not used.
export async function* iteratePages<Body extends PaginatedBody>(
  fetchPage: (query: PageQuery) => Promise<Body>,
  options: { perPage?: number; maxPages?: number } = {},
): AsyncGenerator<Body> {
  const perPage = Math.min(options.perPage ?? MAX_PER_PAGE, MAX_PER_PAGE);
  const maxPages = options.maxPages ?? 1000;
  let page: number | null = 1;
  for (let count = 0; page !== null && count < maxPages; count += 1) {
    const body: Body = await fetchPage({ page, per_page: perPage });
    yield body;
    const next = body.meta?.pagination.next_page ?? null;
    page = next !== null && next > page ? next : null;
  }
}

export async function fetchAllPages<Body extends PaginatedBody, Item>(
  fetchPage: (query: PageQuery) => Promise<Body>,
  pick: (body: Body) => Item[],
  options: { perPage?: number; maxPages?: number } = {},
): Promise<Item[]> {
  const items: Item[] = [];
  for await (const body of iteratePages(fetchPage, options)) {
    items.push(...pick(body));
  }
  return items;
}
