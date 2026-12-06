// Which experimental model is used, and how it is named. Pure, so `node --test` covers it.

/** Pure: which model to use. A remembered pick wins if it still exists; then an "everyday" model; then the server's own default. */
export function pickDefaultSystem(names: string[], remembered: string | null, serverDefault: string | null | undefined): string | null {
  if (remembered && names.includes(remembered)) return remembered;
  const everyday = names.find((name) => name.toLowerCase().includes("everyday"));
  if (everyday) return everyday;
  if (serverDefault && (names.length === 0 || names.includes(serverDefault))) return serverDefault;
  return names[0] ?? serverDefault ?? null;
}

export function modelLabel(name: string): string {
  if (name.includes("bible")) return "Bible (experimental)";
  if (name.includes("everyday")) return "Everyday (experimental)";
  if (name === "OpenAI") return "Hosted (experimental)";
  return name;
}
