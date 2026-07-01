import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// The malleable-inbox promise, pinned to the top. The placeholder advertises the
// capability. If the generator can't build a view, the current one stays and a
// soft note explains — never a blank screen (design decision 4).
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
    <form className="flex gap-2" onSubmit={submit}>
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Reshape your inbox — e.g. “show as a deadline calendar”"
        aria-label="Reshape your inbox with a natural-language instruction"
        className="h-10 flex-1 rounded-full bg-card px-4"
      />
      <Button type="submit" size="lg" className="h-10 rounded-full px-5" aria-label="Apply view">
        Go
      </Button>
    </form>
  );
}
