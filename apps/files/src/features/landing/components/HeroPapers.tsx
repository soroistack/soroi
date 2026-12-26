import { addedFiles, plan } from "~/features/landing/demo-files";

// The papers that look out of the folder. The carpenter's fly in one by one.
export function HeroPapers({ returned }: { returned: number }) {
  return (
    <div aria-hidden className="files-pocket">
      <span className="files-paper" data-in>
        <img src={plan.src} alt="" width={1200} height={800} />
      </span>
      {addedFiles.map((file, i) => (
        <span
          key={file.name}
          className="files-paper files-paper-new"
          data-in={returned > i || undefined}
        >
          {file.src ? (
            <img src={file.src} alt="" width={1200} height={800} />
          ) : (
            <span className="files-quote">
              <b>Quote</b>
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
