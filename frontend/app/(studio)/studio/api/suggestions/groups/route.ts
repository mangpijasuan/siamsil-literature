import { suggestionParams, withOwner } from "@/lib/studio/route";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export function GET(request: Request) {
  return withOwner(() => {
    const parsed = suggestionParams(request.url);
    return parsed ? { kind: "suggestion_groups", ...parsed } : null;
  });
}
