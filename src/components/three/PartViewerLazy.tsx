"use client";
// The 3D code is large, so it loads only on pages that show a part, and never on the server.

import dynamic from "next/dynamic";
import type { PartViewerProps } from "./PartViewer";

const PartViewer = dynamic(() => import("./PartViewer"), {
  ssr: false,
  loading: () => (
    <div className="stage plate flex h-[390px] w-full items-center justify-center rounded-[10px] border border-line text-sm text-muted sm:h-[430px]">Loading the 3D view</div>
  ),
});

export function PartViewerLazy(props: PartViewerProps) {
  return <PartViewer {...props} />;
}
