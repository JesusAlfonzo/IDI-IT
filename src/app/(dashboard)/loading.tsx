import React from "react";
import { PageLoadingSkeleton } from "@/components/shared/loading-skeleton";

export default function DashboardRouteLoading() {
  return <PageLoadingSkeleton cards={4} />;
}
