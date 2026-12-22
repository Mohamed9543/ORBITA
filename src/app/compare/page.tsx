import type { Metadata } from "next";
import { Header } from "@/components/ui/Header";
import { Compare } from "@/components/compare/Compare";
import { MESSAGES } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { isBodyId, type BodyId } from "@/lib/body-ids";
import { isMetricId, type MetricId } from "@/lib/metrics";

export async function generateMetadata(): Promise<Metadata> {
  return { title: MESSAGES[await getLocale()].meta.compareTitle };
}

/** Deep links: /compare?a=earth&b=jupiter&metric=radius */
export default async function ComparerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const a: BodyId = isBodyId(q.a) ? q.a : "earth";
  const b: BodyId = isBodyId(q.b) && q.b !== a ? q.b : a === "jupiter" ? "earth" : "jupiter";
  const metric: MetricId = isMetricId(q.metric) ? q.metric : "radius";
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main id="main" className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <Compare initialA={a} initialB={b} initialMetric={metric} />
      </main>
    </div>
  );
}
