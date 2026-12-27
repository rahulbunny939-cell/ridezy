import { useEffect, useState } from "react";
import { TextBox } from "./big-input";
import { Button } from "./button";
import { Popup } from "./popup";

let show;
// Asks before doing something. await ask({ title, note, yes, no, danger }) gives true or false.
// With field, the person types an answer and gets that text back.
export const ask = (question) => new Promise((answer) => show({ ...question, answer }));

// Draws the question. Mounted once, at the root of the app.
export function AskHost() {
  const [q, setQ] = useState(null);
  useEffect(() => { show = setQ; }, []);
  if (!q) return null;
  const done = (answer) => { q.answer(answer); setQ(null); };
  const submit = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = q.field && new FormData(e.currentTarget).get("answer").trim();
    if (!q.field || text) done(text || true);
  };
  return (
    <Popup title={q.title} note={q.note} onClose={() => done(false)}>
      <form onSubmit={submit} className="space-y-2 pt-1">
        {q.field && <TextBox name="answer" aria-label={q.field} placeholder={q.field} required />}
        <Button type="submit" variant={q.danger ? "danger" : "brand"} size="xl" className="w-full">{q.yes}</Button>
        <Button type="button" variant="quiet" size="xl" className="w-full text-base" onClick={() => done(false)}>{q.no || "Go back"}</Button>
      </form>
    </Popup>
  );
}
