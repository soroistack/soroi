import { PdfRow } from "~/features/list/components/PdfRow";

const now = new Date(0);
const DAY = 86_400_000;

const row = (id: string, pageCount: number, size: number, age: number) => ({
  id,
  name: `${id}.pdf`,
  pageCount,
  size,
  updatedAt: new Date(-age),
});

const filled = row("Trip form, Kaisa", 1, 41_300, 0);
const files = [
  row("Trip form", 1, 35_900, 2.4 * 3_600_000),
  row("Lease, Kopli 52", 5, 1_870_000, 3 * DAY),
  row("Car insurance", 3, 412_000, 11 * DAY),
  row("Boiler manual", 38, 6_240_000, 19 * DAY),
];

// The list of PDFs. The filled form lands on top of it when it is saved.
export function HeroFiles({ saved }: { saved: boolean }) {
  return (
    <div className="relative">
      <span data-sheet="saved" className="pdf-row-end" />
      <ul className="pdf-files rounded-panel bg-surface flex flex-col p-1 shadow-sm">
        <li className="pdf-slot" data-open={saved || undefined}>
          <ul className="min-h-0 overflow-hidden">
            <PdfRow row={filled} now={now} />
          </ul>
        </li>
        {files.map((file) => (
          <PdfRow key={file.id} row={file} now={now} />
        ))}
      </ul>
    </div>
  );
}
