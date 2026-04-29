import { BottomCtaBand, GhostCta, PrimaryCta } from "@/components/marketing/ui";

type MarketingPlaceholderProps = {
  title: string;
  description: string;
};

export function MarketingPlaceholder({ title, description }: MarketingPlaceholderProps) {
  return (
    <>
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
        <p className="mt-4 text-base leading-relaxed text-[#9ca3af]">{description}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <PrimaryCta href="/dashboard">Launch app →</PrimaryCta>
          <GhostCta href="/">Back to home</GhostCta>
        </div>
      </section>
      <BottomCtaBand />
    </>
  );
}
