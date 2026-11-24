export function CodeView({ lines }: { lines: string[] }) {
  return (
    <div className="code overflow-x-auto py-2 font-mono text-xs leading-5">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((html, i) => (
            <tr
              key={i}
              id={`L${i + 1}`}
              className="hover:bg-raised/40 target:bg-accent/15"
            >
              <td className="text-fg-subtle w-px pr-3 pl-4 text-right align-top select-none sm:pl-5">
                <a href={`#L${i + 1}`} className="hover:text-fg">
                  {i + 1}
                </a>
              </td>
              <td
                className="text-fg pr-4 whitespace-pre"
                dangerouslySetInnerHTML={{ __html: html || " " }}
              />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
