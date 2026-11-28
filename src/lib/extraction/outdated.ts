/** The latest successful AI run read different notes from the ones saved now. */
export const runOutdated = (run: { notes_snapshot: string } | null, notes: string) =>
  run !== null && run.notes_snapshot !== notes;
