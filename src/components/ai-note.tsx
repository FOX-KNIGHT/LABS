import { Info } from "lucide-react";
import { AI_NOTE_TEXT, AI_SCORING_NOTE_TEXT } from "@/lib/ai/schemas";
import { cn } from "./styles";

export { AI_NOTE_TEXT, AI_SCORING_NOTE_TEXT };

export function AiNote({ text = AI_NOTE_TEXT, className }: { text?: string; className?: string }) {
  return (
    <p className={cn("mt-2 flex items-center gap-1.5 text-xs text-muted", className)} role="note">
      <Info aria-hidden className="h-3.5 w-3.5 shrink-0 text-blue-t" />
      <span>{text}</span>
    </p>
  );
}
