export function CodeView({ lines }: { lines: string[] }) {
  return (
    <div className="code overflow-x-auto py-2 font-mono text-xs leading-5">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((html, i) => (
            <tr key={i} id={`L${i + 1}`} className="hover:bg-raised/40 target:bg-accent/15">
              <td className="w-px pr-3 pl-4 text-right align-top text-fg-subtle select-none sm:pl-5">
                <a href={`#L${i + 1}`} className="hover:text-fg">
                  {i + 1}
                </a>
              </td>
              <td className="pr-4 whitespace-pre text-fg" dangerouslySetInnerHTML={{ __html: html || " " }} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
