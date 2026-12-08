import type { Metadata } from "next";
import Link from "next/link";
import CourseCatalog from "@/components/CourseCatalog";
import { getLearningGroups, type LearningEntry } from "@/lib/api";
import "./courses.css";

export const metadata: Metadata = {
  title: "Courses | Siamsil Learning",
  description: "Explore learning collections from Siamsil.",
};

export default async function CoursesPage() {
  let groups: Record<string, LearningEntry[]> = {};
  let unavailable = false;
  try {
    groups = (await getLearningGroups()).groups;
  } catch {
    unavailable = true;
  }
  return (
    <main className="courses-page">
      <Link className="courses-back" href="/learning">← Back to Learning</Link>
      <h1>Siamsil Learning</h1>
      <p>Explore Zomi learning collections and citizenship practice.</p>
      <CourseCatalog groups={groups} unavailable={unavailable} />
    </main>
  );
}
