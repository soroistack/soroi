import type { ChartMode, Sort } from "~/features/stats/stats";

export function overviewHref({
  sort,
  tag,
  chart,
}: {
  sort: Sort;
  tag: string;
  chart: ChartMode;
}) {
  const params = new URLSearchParams();
  if (tag) params.set("tag", tag);
  if (sort !== "visitors") params.set("sort", sort);
  if (chart !== "visitors") params.set("chart", chart);
  const query = params.toString();
  return query ? `/?${query}` : "/";
}
