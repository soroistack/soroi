export type ChartTone = "accent" | "info" | "success" | "warning" | "danger" | "neutral";

// Full class names, so Tailwind finds them in the source.
export const chartTones: Record<ChartTone, { stroke: string; fill: string; bg: string }> = {
  accent: { stroke: "stroke-accent", fill: "fill-accent", bg: "bg-accent" },
  info: { stroke: "stroke-info", fill: "fill-info", bg: "bg-info" },
  success: { stroke: "stroke-success", fill: "fill-success", bg: "bg-success" },
  warning: { stroke: "stroke-warning", fill: "fill-warning", bg: "bg-warning" },
  danger: { stroke: "stroke-danger", fill: "fill-danger", bg: "bg-danger" },
  neutral: { stroke: "stroke-fg-subtle", fill: "fill-fg-subtle", bg: "bg-fg-subtle" },
};
