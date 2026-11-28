import { formatDate } from "@/lib/dates";
import { FLAG_LABEL, STATUS_LABEL, TYPE_LABEL } from "@/lib/extraction/labels";
import type { listSuggestions } from "@/lib/meetings/queries";

type Item = Awaited<ReturnType<typeof listSuggestions>>[number];

export function Suggestions({ items, names }: { items: Item[]; names: Map<string, string> }) {
  return (
    <ol className="mt-5 border-t border-line">
      {items.map((item) => {
        const isAction = item.item_type === "action";
        const owner = item.owner_person_id ? names.get(item.owner_person_id) : null;
        const facts: [string, string][] = [];
        if (isAction || item.item_type === "decision") {
          facts.push([isAction ? "Owner" : "Decided by", owner ?? (item.owner_text ? `"${item.owner_text}", not matched to a person` : "Not stated")]);
        }
        if (isAction) {
          facts.push(["Due", item.due_date ? `${formatDate(item.due_date)}${item.flags.includes("date_derived") ? " (to confirm)" : ""}` : "No date"]);
        }
        if (item.deadline_text) facts.push(["Wording in notes", item.deadline_text]);
        if (isAction) facts.push(["Priority", item.priority ?? "Not stated"]);
        if (item.dependency_text) facts.push(["Waits for (AI summary)", item.dependency_text]);
        if (item.follow_up_text) facts.push(["Follow-up (AI summary)", item.follow_up_text]);
        // "No owner" and "No due date" are already shown as facts above.
        const flags = item.flags.filter((f: string) => !["missing_owner", "missing_deadline", "date_derived"].includes(f));

        return (
          <li key={item.id} className="border-b border-line py-5">
            <p className="text-sm text-muted">{TYPE_LABEL[item.item_type]}, {STATUS_LABEL[item.review_status].toLowerCase()}</p>
            <h3 className="mt-1 text-[17px] font-bold">{item.description}</h3>
            <blockquote className="mt-2 max-w-[70ch] border-l-2 border-mark-line pl-3">
              {item.evidence_verified
                ? <mark className="bg-mark px-1 text-ink">{item.source_evidence}</mark>
                : <><p className="text-sm font-semibold text-danger">Not found in the notes. The AI returned:</p><p>{item.source_evidence}</p></>}
            </blockquote>
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
              {facts.map(([label, value]) => (
                <div key={label}><dt className="text-sm text-muted">{label}</dt><dd className="text-[15px] font-semibold">{value}</dd></div>
              ))}
            </dl>
            {flags.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {flags.map((f: string) => <li key={f} className="rounded-md border border-line bg-side px-2.5 py-1 text-sm">{FLAG_LABEL[f] ?? f}</li>)}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
