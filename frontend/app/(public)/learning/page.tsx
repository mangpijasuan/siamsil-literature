import type { Metadata } from "next";
import LearningClient from "@/components/LearningClient";
import { describeApiProblem, getLearningGroups } from "@/lib/api";
import type { Problem } from "@/lib/problems";

export const metadata: Metadata = {
  title: "Learn Zomi",
  description: "Learn everyday Zomi phrases reviewed by Zomi teachers, and practise for the U.S. citizenship test.",
  alternates: { canonical: "/learning" },
};

export default async function LearningPage() {
  let groups: Record<string, import("@/lib/api").LearningEntry[]> = {};
  let error: Problem | null = null;

  try {
    const data = await getLearningGroups();
    groups = data.groups;
  } catch (caught) {
    error = describeApiProblem(caught, "Learning");
  }

  return <LearningClient groups={groups} error={error} />;
}
