const LINK = /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/g;

export function MailText({ text }: { text: string }) {
  return (
    <div className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
      {text.split(LINK).map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </div>
  );
}
