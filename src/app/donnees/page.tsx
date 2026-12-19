import type { Metadata } from "next";
import { Header } from "@/components/ui/Header";
import { RedisPanel } from "@/components/redis/RedisPanel";

export const metadata: Metadata = { title: "Données & Redis — ORBITA" };

export default function DonneesPage() {
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <RedisPanel />
      </main>
    </div>
  );
}
