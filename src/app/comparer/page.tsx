import type { Metadata } from "next";
import { Header } from "@/components/ui/Header";
import { Compare } from "@/components/compare/Compare";
import { isBodyId, type BodyId } from "@/lib/bodies";
import { isMetricId, type MetricId } from "@/lib/metrics";

export const metadata: Metadata = { title: "Comparer les planètes — ORBITA" };

export default async function ComparerPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const a: BodyId = isBodyId(q.a) ? q.a : "earth";
  const b: BodyId = isBodyId(q.b) && q.b !== a ? q.b : a === "jupiter" ? "earth" : "jupiter";
  const metric: MetricId = isMetricId(q.metric) ? q.metric : "radius";
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <Compare initialA={a} initialB={b} initialMetric={metric} />
      </main>
    </div>
  );
}
