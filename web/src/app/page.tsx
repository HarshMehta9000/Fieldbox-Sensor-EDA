import { AnomalyLab } from "@/components/AnomalyLab";
import { BlackoutTimeline } from "@/components/BlackoutTimeline";
import { CorrelationMatrix } from "@/components/CorrelationMatrix";
import { FieldboxProvider } from "@/components/FieldboxContext";
import { Footer } from "@/components/Footer";
import { Hero } from "@/components/Hero";
import { NarratorPanel } from "@/components/NarratorPanel";
import { NavBar } from "@/components/NavBar";
import { Overview } from "@/components/Overview";
import { Pipeline } from "@/components/Pipeline";
import { QualityScorer } from "@/components/QualityScorer";

export default function Page() {
  return (
    <FieldboxProvider>
      <NavBar />
      <main className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6">
        <Hero />
        <Overview />
        <AnomalyLab />
        <QualityScorer />
        <BlackoutTimeline />
        <CorrelationMatrix />
        <NarratorPanel />
        <Pipeline />
      </main>
      <Footer />
    </FieldboxProvider>
  );
}
