const STEPS = [
  {
    title: "Describe it",
    text: "What you promote, for whom, and the offer.",
  },
  {
    title: "Pick and refine",
    text: "Pick the best design and copy. Ask for bolder, calmer or other colors.",
  },
  {
    title: "Export",
    text: "Every size for Instagram, Facebook and Google Ads in one zip.",
  },
];

export function HowItWorks() {
  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {STEPS.map((step, i) => (
        <li key={step.title} className="flex gap-3">
          <span className="font-display text-accent text-lg leading-none font-medium tabular-nums">
            {i + 1}
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">{step.title}</span>
            <span className="text-fg-muted text-caption">{step.text}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
