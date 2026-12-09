import { Plus } from "lucide-react";
import { SectionIntro } from "~/features/landing/components/SectionIntro";
import { useT } from "~/features/i18n/use-t";

const QUESTIONS = [
  {
    question: "landing.faq.whereDoMyServers",
    answer:
      "landing.faq.inDataCentersIn",
  },
  {
    question: "landing.faq.whatCanIDeploy",
    answer:
      "landing.faq.anythingWithADockerfile",
  },
  {
    question: "landing.faq.canISshIn",
    answer:
      "landing.faq.yesEveryServerIs",
  },
  {
    question: "landing.faq.whatIfIStop",
    answer:
      "landing.faq.nothingIsLockedIn",
  },
  {
    question: "landing.faq.whatAboutMyDomains",
    answer:
      "landing.faq.theyStayAtYour",
  },
  {
    question: "landing.faq.howDoBackupsWork",
    answer:
      "landing.faq.everyNightSoroiDeploy",
  },
] as const;

export function FaqSection() {
  const t = useT();
  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="grid scroll-mt-8 grid-cols-[minmax(0,1fr)] items-start gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16"
    >
      <SectionIntro id="faq-heading" title={t("landing.faqSection.questions")}>
        <p>{t("landing.faqSection.shortAnswersToThe")}</p>
      </SectionIntro>
      <div className="border-line border-t">
        {QUESTIONS.map((item) => (
          <details key={item.question} className="group border-line border-b">
            <summary className="text-fg hover:text-ion flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium transition-colors duration-150 [&::-webkit-details-marker]:hidden">
              {t(item.question)}
              <Plus
                aria-hidden
                className="text-fg-subtle size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-open:rotate-45"
              />
            </summary>
            <p className="text-fg-muted max-w-[62ch] pb-5 text-[0.9375rem]">
              {t(item.answer)}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
