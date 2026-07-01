import { useState } from "react";

// The malleable-inbox promise, pinned to the top. The placeholder advertises the
// capability. In v1 the view-spec generator (T6) isn't wired yet, so any request
// keeps the current view and shows a soft "couldn't build that view" note —
// never a blank screen (design decision 4).
interface Props {
  onInstruction: (text: string) => void;
}

export function NLBar({ onInstruction }: Props) {
  const [text, setText] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onInstruction(trimmed);
    setText("");
  }

  return (
    <form className="nlbar" onSubmit={submit}>
      <input
        className="nlbar__input"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Reshape your inbox — e.g. “show as a deadline calendar”"
        aria-label="Reshape your inbox with a natural-language instruction"
      />
      <button className="nlbar__btn" type="submit" aria-label="Apply view">
        Go
      </button>
    </form>
  );
}
