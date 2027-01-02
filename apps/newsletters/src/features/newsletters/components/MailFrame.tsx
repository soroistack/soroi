import { useEffect, useEffectEvent, useRef, useState } from "react";
import { cn } from "@soroi/ui";
import {
  mailDocument,
  openMail,
} from "~/features/newsletters/components/mail-document";

export function MailFrame({
  html,
  postalAddress,
  isPhone = false,
  onWords,
}: {
  html: string;
  postalAddress: string;
  isPhone?: boolean;
  onWords?: (mark: string, words: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(640);
  const canEdit = Boolean(onWords);
  const words = useEffectEvent((mark: string, text: string) =>
    onWords?.(mark, text),
  );

  useEffect(() => {
    const element = frame.current!;
    let close = () => {};
    function open() {
      close();
      const mail = element.contentDocument;
      if (!mail?.body?.childElementCount) return;
      close = openMail(mail, {
        height: setHeight,
        words: canEdit ? (mark, text) => words(mark, text) : undefined,
      });
    }
    open();
    element.addEventListener("load", open);
    return () => {
      element.removeEventListener("load", open);
      close();
    };
  }, [canEdit]);

  return (
    <iframe
      ref={frame}
      title="The mail"
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      srcDoc={mailDocument(html, postalAddress)}
      style={{ height }}
      className={cn(
        "rounded-panel block max-w-full self-center bg-white",
        isPhone ? "w-94" : "w-full",
      )}
    />
  );
}
