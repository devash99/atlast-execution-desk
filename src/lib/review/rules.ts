/**
 * What the review screen asks for before approval. The database enforces the same rules
 * (see supabase/migrations/..._review.sql), so this file only decides what to show.
 */
export type ItemType = "action" | "decision" | "suggestion" | "open_question";

export type ReviewItem = {
  id: string;
  origin: "ai" | "manual" | "split";
  item_type: ItemType;
  description: string;
  source_evidence: string | null;
  evidence_start: number | null;
  evidence_verified: boolean;
  owner_text: string | null;
  owner_person_id: string | null;
  deadline_text: string | null;
  due_date: string | null;
  priority: string | null;
  dependency_text: string | null;
  follow_up_text: string | null;
  flags: string[];
  review_status: string;
  review_note: string | null;
};

export type Person = { id: string; name: string; external: boolean; affiliation: string | null };

export type Confirmation = "no_owner" | "no_date" | "derived_date" | "no_follow_up" | "no_chaser";

export const CONFIRM_LABEL: Record<Confirmation, string> = {
  no_owner: "Approve with no owner for now",
  no_date: "Approve with no due date",
  derived_date: "I've checked the due date worked out from the wording",
  no_follow_up: "No follow-up is needed for this outside contact",
  no_chaser: "Leave the person following up unassigned",
};

export type Draft = {
  item_type: ItemType;
  description: string;
  owner_person_id: string;
  due_date: string;
  priority: string;
  quote: string;
  depends_on: string[];
  external_dependency: string;
  follow_up_on: boolean;
  stakeholder_id: string;
  assigned_to: string;
  follow_up_date: string;
  follow_up_description: string;
  attention_on: boolean;
  attention_type: "decision" | "approval" | "action";
  attention_reason: string;
  supersedes_decision_id: string;
  confirmed: Confirmation[];
};

const isExternal = (id: string, people: Person[]) => people.some((p) => p.id === id && p.external);

/** False for text that only names someone, such as "Nisha" or "Dr. Sheikh". The reviewer then writes it. */
export function describesFollowUp(text: string | null, people: Person[]) {
  const words = (value: string) => value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const nameWords = new Set(["dr", "mr", "ms", "mrs", "prof", "with", ...people.flatMap((p) => words(`${p.name} ${p.affiliation ?? ""}`))]);
  return words(text ?? "").some((word) => !nameWords.has(word));
}

/** Starting values. Nothing is guessed: the contact is filled only when the owner is that contact. */
export function newDraft(item: ReviewItem, people: Person[]): Draft {
  const owner = item.owner_person_id ?? "";
  const external = item.flags.includes("external_commitment") || isExternal(owner, people);
  return {
    item_type: item.item_type,
    description: item.description,
    owner_person_id: owner,
    due_date: item.due_date ?? "",
    priority: item.priority ?? "",
    quote: item.evidence_verified ? item.source_evidence ?? "" : "",
    depends_on: [],
    external_dependency: "",
    follow_up_on: item.item_type === "action" && external,
    stakeholder_id: isExternal(owner, people) ? owner : "",
    assigned_to: "",
    follow_up_date: "",
    follow_up_description: describesFollowUp(item.follow_up_text, people) ? item.follow_up_text ?? "" : "",
    attention_on: false, // a person has to decide this; an AI flag only prompts the question
    attention_type: item.flags.includes("founder_decision_suggested") ? "decision" : "approval",
    attention_reason: "",
    supersedes_decision_id: "",
    confirmed: [],
  };
}

export function neededConfirmations(draft: Draft, item: ReviewItem, people: Person[]): Confirmation[] {
  if (draft.item_type !== "action") return [];
  const needed: Confirmation[] = [];
  if (!draft.owner_person_id) needed.push("no_owner");
  if (!draft.due_date) needed.push("no_date");
  else if (item.flags.includes("date_derived")) needed.push("derived_date");
  const external = item.flags.includes("external_commitment") || isExternal(draft.owner_person_id, people);
  if (draft.follow_up_on) {
    if (!draft.assigned_to) needed.push("no_chaser");
  } else if (external) needed.push("no_follow_up");
  return needed;
}

/** The editable fields, as the database functions expect them. */
export function editPayload(draft: Draft) {
  return {
    item_type: draft.item_type,
    description: draft.description,
    owner_person_id: draft.owner_person_id || null,
    due_date: draft.due_date || null,
    priority: draft.priority || null,
    source_evidence: draft.quote || null,
  };
}

export function approvalPayload(draft: Draft, item: ReviewItem, people: Person[]) {
  const action = draft.item_type === "action";
  return {
    ...editPayload(draft),
    // only ticks that still apply are sent
    confirmed: neededConfirmations(draft, item, people).filter((c) => draft.confirmed.includes(c)),
    depends_on: action ? draft.depends_on : [],
    external_dependency: action ? draft.external_dependency.trim() || null : null,
    follow_up: action && draft.follow_up_on ? {
      stakeholder_id: draft.stakeholder_id || null,
      assigned_to: draft.assigned_to || null,
      due_date: draft.follow_up_date || null,
      description: draft.follow_up_description,
    } : null,
    founder_attention: action && draft.attention_on
      ? { type: draft.attention_type, reason: draft.attention_reason } : null,
    supersedes_decision_id: draft.item_type === "decision" ? draft.supersedes_decision_id || null : null,
  };
}
