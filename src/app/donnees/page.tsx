import type { Metadata } from "next";
import { Header } from "@/components/ui/Header";
import { RedisPanel } from "@/components/redis/RedisPanel";
import { MESSAGES } from "@/i18n";
import { getLocale } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: MESSAGES[await getLocale()].meta.dataTitle };
}

export default function DonneesPage() {
  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main id="main" className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
        <RedisPanel />
      </main>
    </div>
  );
}
