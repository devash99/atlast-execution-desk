"use client";

import { useState } from "react";
import { TYPE_LABEL } from "@/lib/extraction/labels";

export function AddItemForm({ initialQuote, pending, onAdd, onCancel }: {
  initialQuote: string; pending: boolean;
  onAdd: (input: { quote: string; item_type: string; description: string }) => void; onCancel: () => void;
}) {
  const [quote, setQuote] = useState(initialQuote);
  const [type, setType] = useState("action");
  const [description, setDescription] = useState("");

  return (
    <form className="mt-4 space-y-4 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); onAdd({ quote: quote.trim(), item_type: type, description }); }}>
      <div>
        <label className="label" htmlFor="add-quote">Supporting text from the notes</label>
        <textarea id="add-quote" className="field" rows={3} required value={quote} onChange={(e) => setQuote(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="add-type">Type</label>
        <select id="add-type" className="field" value={type} onChange={(e) => setType(e.target.value)}>
          {Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="add-description">Description</label>
        <input id="add-description" className="field" required maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="flex gap-3">
        <button className="btn btn-primary" disabled={pending}>{pending ? "Saving..." : "Add item"}</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
