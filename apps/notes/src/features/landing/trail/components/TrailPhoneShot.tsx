import phoneDark from "~/features/landing/trail/shots/phone-dark.webp";
import phoneLight from "~/features/landing/trail/shots/phone-light.webp";

export function TrailPhoneShot() {
  return (
    <div className="bg-raised/60 rounded-panel trail-phone px-6 pt-8">
      <picture>
        <source srcSet={phoneDark} media="(prefers-color-scheme: dark)" />
        <img
          src={phoneLight}
          alt="A shared page on a phone. Links to other pages read Private page."
          width={780}
          height={1688}
          loading="lazy"
          className="shadow-menu mx-auto h-auto w-full max-w-80 rounded-t-3xl"
        />
      </picture>
    </div>
  );
}
