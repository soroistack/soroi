export function ComposerText({
  placeholder,
  text,
  longest,
  className,
}: {
  placeholder: string;
  text: string;
  longest: string;
  className: string;
}) {
  return (
    <p
      className={`grid text-sm leading-6 *:col-start-1 *:row-start-1 ${className}`}
    >
      <span className="invisible">{longest}</span>
      {text ? (
        <span>
          {text}
          <span className="trail-caret" />
        </span>
      ) : (
        <span className="text-fg-subtle">{placeholder}</span>
      )}
    </p>
  );
}
