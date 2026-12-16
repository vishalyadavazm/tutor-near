import { notFound } from "next/navigation";
import TestFeedbackManager from "@/components/test-series/TestFeedback";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ test_series?: string }>;
}) {
  const { test_series } = await searchParams;
  if (
    test_series &&
    (!/^\d+$/.test(test_series) ||
      !Number.isSafeInteger(Number(test_series)) ||
      Number(test_series) < 1)
  )
    notFound();
  return (
    <TestFeedbackManager
      testId={test_series ? Number(test_series) : undefined}
    />
  );
}
