import Link from "next/link";
import {
  FiArrowRight,
  FiAward,
  FiBookOpen,
  FiCheckSquare,
  FiClock,
} from "react-icons/fi";

const features = [
  {
    Icon: FiClock,
    title: "Timed practice",
    description: "Follow the countdown on tests with a time limit.",
  },
  {
    Icon: FiCheckSquare,
    title: "Save and resume",
    description:
      "Answers save as you go. Resume an unfinished test while time remains.",
  },
  {
    Icon: FiAward,
    title: "Results and leaderboards",
    description:
      "Review your score, answers and explanations, then see where you rank.",
  },
];

export default function HomeTestSeries({
  href,
  isLoggedIn,
}: {
  href: string;
  isLoggedIn: boolean;
}) {
  return (
    <section
      id="test-series"
      aria-labelledby="test-series-heading"
      className="scroll-mt-24 px-5 py-12 sm:px-8 sm:py-16"
    >
      <div className="mx-auto grid max-w-7xl gap-8 overflow-hidden rounded-3xl border border-slate-200 bg-[#F8FAFC] p-6 sm:p-9 lg:grid-cols-2 lg:gap-16 lg:p-11">
        <div className="flex flex-col items-start justify-center">
          <span className="mb-5 inline-flex items-center gap-2 rounded-lg border border-orange-100 bg-orange-50 px-3 py-2 text-xs font-semibold text-brand-orange">
            <FiBookOpen aria-hidden="true" className="h-4 w-4" />
            TEST SERIES
          </span>
          <h2
            id="test-series-heading"
            className="text-2xl font-semibold tracking-tight text-brand-navy sm:text-3xl lg:text-4xl"
          >
            Prepare with{" "}
            <span className="text-brand-orange">practice tests.</span>
          </h2>
          <p className="mt-4 max-w-md text-sm leading-7 text-slate-600">
            Choose a published test from teachers and admins. Answer the
            questions, review your results and see what to practise next.
          </p>
          <Link
            href={href}
            className="mt-7 inline-flex items-center justify-center gap-2.5 rounded-xl bg-brand-orange px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#cf5312] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-orange"
          >
            {isLoggedIn ? "Explore test series" : "Sign in to explore tests"}
            <FiArrowRight aria-hidden="true" />
          </Link>
        </div>
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white px-5 sm:px-6">
          {features.map(({ Icon, title, description }) => (
            <li key={title} className="flex items-start gap-4 py-5 sm:py-6">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-lavender text-brand-navy">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-brand-navy">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-500">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
