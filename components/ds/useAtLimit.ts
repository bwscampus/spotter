import { useState, type FormEvent } from "react";

/**
 * A field with a maxLength drops the end of a long paste without a word. This says so once the words reach the limit.
 * Give `onInput` to the field and show `note` under it.
 */
export function useAtLimit(max: number | undefined): { note: string | null; onInput: (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => void } {
  const [at, setAt] = useState(false);
  return {
    note: at ? `That's all that fits: ${max} characters. Check how it ends.` : null,
    onInput: (event) => setAt(max !== undefined && event.currentTarget.value.length >= max),
  };
}
