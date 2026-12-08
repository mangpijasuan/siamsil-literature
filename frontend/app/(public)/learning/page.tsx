import type { Metadata } from "next";
import LearningClient from "@/components/LearningClient";
import { getLearningGroups } from "@/lib/api";

export const metadata: Metadata = {
  title: "Learn Zomi",
  description: "Learn everyday Zomi phrases reviewed by Zomi teachers, and practise for the U.S. citizenship test.",
  alternates: { canonical: "/learning" },
};

export default async function LearningPage() {
  let groups: Record<string, import("@/lib/api").LearningEntry[]> = {};
  let error: string | null = null;

  try {
    const data = await getLearningGroups();
    groups = data.groups;
  } catch {
    error = "Learning materials are temporarily unavailable. Please try again later.";
  }

  return <LearningClient groups={groups} error={error} />;
}
