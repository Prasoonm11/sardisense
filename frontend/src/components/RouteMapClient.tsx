"use client";

import dynamic from "next/dynamic";
import type { RouteCheckpoint } from "@/lib/api";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 w-full items-center justify-center rounded-2xl bg-neutral-100 text-sm font-medium text-neutral-500">
      Loading route map...
    </div>
  ),
});

export default function RouteMapClient({
  checkpoints,
}: {
  checkpoints: RouteCheckpoint[];
}) {
  return <RouteMap checkpoints={checkpoints} />;
}