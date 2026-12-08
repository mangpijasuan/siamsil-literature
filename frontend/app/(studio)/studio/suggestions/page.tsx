import { redirect } from "next/navigation";

import SuggestionsWorkspace from "@/components/studio/SuggestionsWorkspace";
import { currentSession } from "@/lib/studio/guard";

export const dynamic = "force-dynamic";

export default async function SuggestionsPage() {
  if (!(await currentSession())) redirect("/studio/login");
  return <SuggestionsWorkspace />;
}
