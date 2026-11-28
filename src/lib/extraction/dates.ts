const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
const WEEKDAYS = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const VAGUE = /\b(next|this|coming|following)\s+(week|month|quarter|year)\b|\b(soon|later|asap|eventually)\b/i;
// "after seeing...", "once approved": the wording describes a condition, not a calendar date.
const CONDITION = /\b(after|once|when|if|until)\b/i;

// "23 or 24 November", "3-5 December": a choice or a range is not a deadline.
const DAY_RANGE = /\b\d{1,2}(?:st|nd|rd|th)?\s*(?:or|and|to|-|\u2013|\/)\s*\d{1,2}(?:st|nd|rd|th)?\b/i;

const iso = (d: Date) => d.toISOString().slice(0, 10);

export type DerivedDate = { dueDate: string | null; needsConfirmation: boolean };
const NONE: DerivedDate = { dueDate: null, needsConfirmation: false };

/**
 * Turns the deadline wording from the notes into a date, using fixed rules.
 * Anything unclear stays undated for a person to decide.
 */
export function deriveDueDate(wording: string | null, meetingDate: string): DerivedDate {
  if (!wording) return NONE;
  const text = wording.toLowerCase();
  if (VAGUE.test(text) || CONDITION.test(text) || DAY_RANGE.test(text)) return NONE;

  const meeting = new Date(`${meetingDate}T00:00:00Z`);
  const month = `(${MONTHS.join("|")})`;
  const dayFirst = [...text.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}\\b(?:\\s+(\\d{4}))?`, "g"))]
    .map((m) => ({ day: +m[1], month: MONTHS.indexOf(m[2]), year: m[3] ? +m[3] : null }));
  const monthFirst = [...text.matchAll(new RegExp(`\\b${month}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, "g"))]
    .map((m) => ({ day: +m[2], month: MONTHS.indexOf(m[1]), year: m[3] ? +m[3] : null }));
  const written = [...dayFirst, ...monthFirst];
  if (written.length > 1) return NONE; // two dates: a person must choose

  if (written.length === 1) {
    const { day, month: m, year } = written[0];
    let date = new Date(Date.UTC(year ?? meeting.getUTCFullYear(), m, day));
    if (date.getUTCDate() !== day) return NONE; // for example 31 November
    // "5 January" said in December means next year
    if (!year && meeting.getTime() - date.getTime() > 180 * 86400000) {
      date = new Date(Date.UTC(meeting.getUTCFullYear() + 1, m, day));
    }
    return { dueDate: iso(date), needsConfirmation: false };
  }

  const days = WEEKDAYS.filter((d) => new RegExp(`\\b${d}\\b`).test(text));
  if (days.length === 1) {
    const ahead = (WEEKDAYS.indexOf(days[0]) - meeting.getUTCDay() + 7) % 7 || 7;
    return { dueDate: iso(new Date(meeting.getTime() + ahead * 86400000)), needsConfirmation: true };
  }
  return NONE;
}
