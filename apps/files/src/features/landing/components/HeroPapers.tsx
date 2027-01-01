import { kitchenFiles } from "~/features/landing/demo-files";

export function HeroPapers({ uploaded }: { uploaded: number }) {
  return (
    <div aria-hidden className="files-pocket">
      {kitchenFiles.map((file, i) =>
        file.mime === "text/csv" ? null : (
          <span
            key={file.name}
            className="files-paper"
            data-in={uploaded > i || undefined}
          >
            {file.mime === "text/plain" ? (
              <span className="files-list">
                <b>What we want</b>
                <i />
                <i />
                <i />
                <i />
              </span>
            ) : (
              <img src={file.src} alt="" width={1200} height={800} />
            )}
          </span>
        ),
      )}
    </div>
  );
}
