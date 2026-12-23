// The word in the page title whose thread runs down to the demo, the sheet with data-sheet="hub".
export function TrailWord({ children }: { children: string }) {
  return (
    <span data-link="hub" data-exit="down" className="trail-link">
      {children}
    </span>
  );
}
