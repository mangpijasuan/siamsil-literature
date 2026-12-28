import { headers } from "next/headers";
import type { Problem } from "@/lib/problems";
import { describeApiProblem, getDailyWordOrNull, getDictionaryLetters, searchDictionary, DictionaryEntry } from "@/lib/api";
import { clientAddress } from "@/lib/client-address";
import DictionaryShell from "@/components/DictionaryShell";

type Props = { searchParams: Promise<{ q?: string; letter?: string; dir?: string }> };

export default async function DictionaryPage({ searchParams }: Props) {
  const { q, letter, dir } = await searchParams;
  const query = q?.trim() ?? "";
  const activeLetter = letter?.toUpperCase() ?? "All";
  // zom-en: links from before Zomi was labelled ctd.
  const direction = dir === "ctd-en" || dir === "zom-en" ? "ctd-en" : "en-ctd";
  const visitorAddress = clientAddress((await headers()).get("x-forwarded-for"));

  let entries: DictionaryEntry[] = [];
  let letters: Array<{ letter: string; count: number }> = [];
  let error: Problem | null = null;
  // The word of the day is only for the empty page; a failure just leaves it out.
  const wordOfDay = !query && activeLetter === "All" ? await getDailyWordOrNull(visitorAddress) : null;

  try {
    const [letterData, searchData] = await Promise.all([
      getDictionaryLetters(visitorAddress),
      query || activeLetter !== "All"
        ? searchDictionary(query, {
            letter: activeLetter !== "All" ? activeLetter : undefined,
            direction,
            limit: 50,
            visitorAddress,
          })
        : Promise.resolve({ results: [] as DictionaryEntry[] }),
    ]);
    letters = letterData.letters;
    entries = searchData.results;
  } catch (failure) {
    error = describeApiProblem(failure, "Dictionary");
  }

  return (
    <DictionaryShell
      key={`${direction}:${activeLetter}:${query}`}
      entries={entries}
      query={query}
      activeLetter={activeLetter}
      direction={direction}
      letters={letters}
      error={error}
      wordOfDay={wordOfDay}
    />
  );
}
