import { headers } from "next/headers";
import type { Problem } from "@/lib/problems";
import TranslateClient from "@/components/TranslateClient";
import { describeApiProblem, searchTranslate, TranslateMatch } from "@/lib/api";
import { clientAddress } from "@/lib/client-address";
import { parseDirection } from "@/lib/translate";

type Props = { searchParams: Promise<{ q?: string; dir?: string | string[] }> };

export default async function TranslatePage({ searchParams }: Props) {
  const { q, dir } = await searchParams;
  const query = q?.trim() ?? "";
  const direction = parseDirection(dir);
  let results: TranslateMatch[] = [];
  let error: Problem | null = null;

  if (query) {
    try {
      const data = await searchTranslate(query, direction, clientAddress((await headers()).get("x-forwarded-for")));
      results = data.results;
    } catch (failure) {
      error = describeApiProblem(failure, "Translation");
    }
  }

  // Keyed by query and direction: each lookup renders fresh, so results never mix directions.
  return (
    <TranslateClient
      key={`${direction}:${query}`}
      query={query}
      direction={direction}
      initialResults={results}
      error={error}
    />
  );
}
