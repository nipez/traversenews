/**
 * FAQ copy for /schools SEO queries. Answers stay generic unless the page
 * already shows live closings / imported break dates — never invent TCAPS
 * spring-break dates here.
 */
export type SchoolsFaqItem = {
  question: string;
  answer: string;
};

export function buildSchoolsFaqItems(input: {
  place: string;
  hasLiveClosings: boolean;
  closingSummary: string | null;
  springBreakHint: string | null;
}): SchoolsFaqItem[] {
  const { place, hasLiveClosings, closingSummary, springBreakHint } = input;

  const closedToday = hasLiveClosings
    ? `Today’s desk list: ${closingSummary}. Scroll up for the live closings strip.`
    : `No closings are reported on our desk list for today. Check the Closings & snow days strip at the top of this page, your district’s parent alerts, and local TV closings lists for the latest.`;

  const spring = springBreakHint
    ? springBreakHint
    : `TCAPS and area spring-break dates are posted on each district’s official calendar. Use the district tabs below (or the Full calendar links) for the current school year — we do not invent break dates.`;

  return [
    {
      question: `Are ${place} schools closed today?`,
      answer: closedToday,
    },
    {
      question: "When is TCAPS spring break?",
      answer: spring,
    },
    {
      question: `Where do I find ${place} school closings and snow days?`,
      answer: `This page lists today’s desk-reported closings for TCAPS and nearby districts when we have them, plus Important dates (half days, no-school days, conferences, and breaks) by district. For storm mornings, also watch your district’s text alerts and the 9&10 / UpNorthLive closings pages.`,
    },
    {
      question: `Where is Grand Traverse-area school board coverage?`,
      answer: `School board meetings and related civic notices land on our Civic calendar when the district or county posts them. Closings, half days, and academic calendars stay on this Schools page so parents can check one hub.`,
    },
  ];
}

export function SchoolsFaq({ items }: { items: SchoolsFaqItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="schools-faq" aria-label="School closings FAQ">
      <h2 className="schools-faq-hed">Common questions</h2>
      <dl className="schools-faq-list">
        {items.map((item) => (
          <div key={item.question} className="schools-faq-item">
            <dt className="schools-faq-q">{item.question}</dt>
            <dd className="schools-faq-a">{item.answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
