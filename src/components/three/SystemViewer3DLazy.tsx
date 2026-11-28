"use client";

import dynamic from "next/dynamic";

export const SystemViewer3DLazy = dynamic(() => import("./SystemViewer3D"), {
  ssr: false,
  loading: () => (
    <div
      className="stage ticks plate flex min-h-[480px] w-full flex-col items-center justify-center gap-3 rounded-[10px] border border-line text-sm text-muted lg:min-h-[620px]"
      aria-busy="true"
    >
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
      <span>Loading interactive 3D hardware bench</span>
    </div>
  ),
});
