"use client";
import { ErrorState } from "@/components/ui/error-state";

export function ErrorStateDemo() {
  return (
    <ErrorState
      title="Something went wrong"
      description="We couldn't load the data. Please try again."
      onRetry={() => window.location.reload()}
    />
  );
}
