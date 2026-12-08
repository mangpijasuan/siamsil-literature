export type SongRecord = { id?: unknown; title?: unknown; lyrics?: unknown; number?: unknown; author?: unknown; source?: unknown; kind?: unknown; review_status?: unknown };
export function songPreview(records: SongRecord[], id: string | null) {
  const songs = records.filter(song => typeof song.id === "string" && typeof song.title === "string" && typeof song.lyrics === "string");
  if (id !== null) {
    const song = songs.find(item => item.id === id);
    return song ? { song: { id: song.id, title: song.title, lyrics: song.lyrics, number: song.number, author: song.author, source: song.source, reviewed: song.review_status === "approved" } } : null;
  }
  return { songs: songs.map(song => ({ id: song.id, title: song.title, number: song.number, author: song.author, reviewed: song.review_status === "approved" })) };
}
