import { deriveDueDate } from "./dates";
import type { AiItem } from "./schema";

export type Person = { id: string; full_name: string };

export type CheckedItem = {
  item_type: AiItem["item_type"];
  description: string;
  source_evidence: string;
  owner_text: string | null;
  owner_person_id: string | null;
  deadline_text: string | null;
  due_date: string | null;
  priority: "High" | "Medium" | "Low" | null;
  dependency_text: string | null;
  follow_up_text: string | null;
  flags: string[];
  ai_original: AiItem;
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordsPattern = (phrase: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(phrase)}(?![\\p{L}\\p{N}])`, "iu");
const containsWords = (text: string, phrase: string) => wordsPattern(phrase).test(text);
const clean = (s: string | null) => s?.trim() || null;

/** A name is matched only when exactly one person fits. */
export function matchPerson(name: string, people: Person[]): { id: string | null; ambiguous: boolean } {
  const wanted = name.toLowerCase();
  const full = people.filter((p) => p.full_name.toLowerCase() === wanted);
  const found = full.length ? full : people.filter((p) => p.full_name.toLowerCase().split(" ")[0] === wanted);
  return { id: found.length === 1 ? found[0].id : null, ambiguous: found.length > 1 };
}

/**
 * The AI sometimes writes a listed person's full name where the notes give only the first name.
 * Returns the first name as the quote writes it, or null if the quote does not have it.
 * Matching then runs on that wording, so a shared first name stays ambiguous.
 */
function firstNameInQuote(name: string, quote: string, people: Person[]): string | null {
  const person = people.find((p) => p.full_name.toLowerCase() === name.toLowerCase());
  return person ? quote.match(wordsPattern(person.full_name.split(" ")[0]))?.[0] ?? null : null;
}

/**
 * Checks one AI suggestion against the saved notes. Anything the notes do not
 * support is removed and flagged, never filled in.
 */
export function checkItem(item: AiItem, notes: string, meetingDate: string, people: Person[]): CheckedItem {
  const flags = new Set<string>(item.flags);
  const first = notes.indexOf(item.quote);
  const found = item.quote.trim() !== "" && first >= 0;
  if (!found) flags.add("quote_not_found");
  else if (notes.indexOf(item.quote, first + 1) >= 0) flags.add("quote_repeated");

  // Only actions and decisions name a responsible person.
  const canHaveOwner = item.item_type === "action" || item.item_type === "decision";
  let ownerText = canHaveOwner ? clean(item.owner_text) : null;
  if (ownerText && !containsWords(notes, ownerText)) {
    ownerText = found ? firstNameInQuote(ownerText, item.quote, people) : null;
    if (!ownerText) flags.add("owner_not_in_notes");
  }
  const owner = ownerText ? matchPerson(ownerText, people) : { id: null, ambiguous: false };
  if (owner.ambiguous) flags.add("ambiguous_owner");
  else if (ownerText && !owner.id) flags.add("owner_not_matched");

  let deadlineText = item.item_type === "action" || item.item_type === "suggestion" ? clean(item.deadline_text) : null;
  if (deadlineText && !notes.toLowerCase().includes(deadlineText.toLowerCase())) {
    deadlineText = null;
    flags.add("deadline_not_in_notes");
  }
  const date = item.item_type === "action" ? deriveDueDate(deadlineText, meetingDate) : { dueDate: null, needsConfirmation: false };
  if (date.needsConfirmation) flags.add("date_derived");
  if (item.item_type === "action") {
    if (!date.dueDate) flags.add("missing_deadline");
    if (!ownerText) flags.add("missing_owner");
  }

  // A priority is kept only if the paragraph holding the quote actually states it.
  let priority = item.item_type === "action" ? item.priority : null;
  if (priority) {
    const paragraph = found ? notes.split(/\n\s*\n/).find((p) => p.includes(item.quote)) ?? item.quote : "";
    const stated = new RegExp(`\\b${priority}\\b[ -]priority|\\bpriority\\b[^.\\n]{0,20}\\b${priority}\\b`, "i");
    if (!stated.test(paragraph)) {
      priority = null;
      flags.add("priority_not_in_notes");
    }
  }

  return {
    item_type: item.item_type,
    description: item.description,
    source_evidence: item.quote,
    owner_text: ownerText,
    owner_person_id: owner.id,
    deadline_text: deadlineText,
    due_date: date.dueDate,
    priority,
    dependency_text: clean(item.dependency_text),
    follow_up_text: clean(item.follow_up_text),
    flags: [...flags],
    ai_original: item,
  };
}
