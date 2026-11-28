export const TYPE_LABEL: Record<string, string> = {
  action: "Action", decision: "Decision", suggestion: "Suggestion", open_question: "Open question",
};

export const STATUS_LABEL: Record<string, string> = {
  pending_review: "Not reviewed", needs_clarification: "Needs clarification",
  approved: "Approved", rejected: "Rejected", split: "Split",
};

export const FLAG_LABEL: Record<string, string> = {
  quote_not_found: "Quote not found in the notes",
  quote_repeated: "Quote appears more than once",
  owner_not_in_notes: "AI named someone who isn't in the notes, so the name was removed",
  owner_not_matched: "Owner doesn't match anyone on file",
  ambiguous_owner: "More than one person has this name",
  missing_owner: "No owner",
  missing_deadline: "No due date",
  date_derived: "Date worked out from the wording. Confirm it",
  deadline_not_in_notes: "AI gave a deadline that isn't in the notes, so it was removed",
  priority_not_in_notes: "AI gave a priority the notes don't state, so it was removed",
  possible_duplicate: "May repeat an item already reviewed",
  external_commitment: "Involves someone outside the team",
  conditional: "Depends on a condition",
  tentative: "Tentative",
  founder_approval_suggested: "May need founder approval",
  founder_decision_suggested: "May need a founder decision",
  changes_earlier_decision: "May change an earlier decision",
};

export const TASK_STATUS_LABEL: Record<string, string> = {
  pending: "pending", in_progress: "in progress", blocked: "blocked", completed: "completed", cancelled: "cancelled",
};
