export function CodeView({ lines }: { lines: string[] }) {
  return (
    <div className="code overflow-x-auto font-mono text-xs leading-5">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((html, i) => (
            <tr key={i} id={`L${i + 1}`} className="code-line">
              <td className="w-px select-none px-3 text-right align-top text-faint">
                <a href={`#L${i + 1}`} className="hover:text-fg">
                  {i + 1}
                </a>
              </td>
              <td className="pr-4 whitespace-pre" dangerouslySetInnerHTML={{ __html: html || " " }} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
