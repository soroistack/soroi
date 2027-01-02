import { useState } from "react";
import { MailFrame } from "~/features/campaigns/components/MailFrame";
import { WidthToggle } from "~/features/campaigns/components/WidthToggle";
import { DEMO_ADDRESS, holidayMail } from "~/features/landing/demo-mails";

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
