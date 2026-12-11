// Offline-cached copy of the SIH'27 hardware roadmap, calculators, and drill runner (/saved/sih-27).
import { ArrowLeft } from "lucide-react";
import { Sih27Workspace } from "@/components/sih27/sih27-workspace";

export const metadata = { title: "Offline SIH'27 plan" };

export default function SavedSih27Page() {
  return (
    <>
      <a href="/saved" className="no-print mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-blue-t hover:underline">
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Saved offline guides
      </a>
      <Sih27Workspace offlineMode />
    </>
  );
}
