import { useState } from "react";
import { DEMO_ADDRESS, holidayMail } from "~/features/landing/demo-mails";
import { MailFrame } from "~/features/newsletters/components/MailFrame";
import { WidthToggle } from "~/features/newsletters/components/WidthToggle";

export function WordsDemo() {
  const [isPhone, setIsPhone] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between">
        <p className="text-fg-muted text-sm">Click a text and type</p>
        <WidthToggle isPhone={isPhone} onChange={setIsPhone} />
      </div>
      <MailFrame
        html={holidayMail}
        postalAddress={DEMO_ADDRESS}
        isPhone={isPhone}
        onWords={() => {}}
      />
    </div>
  );
}
