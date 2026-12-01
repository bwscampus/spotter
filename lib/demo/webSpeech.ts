import type { DeepgramResults, DeepgramWord } from "@/lib/deepgram/config";

// =============================================================================
// The website demo's ears (docs/SPEC.md section 2): the browser's own speech
// recognition, turned into the same shape of result the real board gets from
// Deepgram, so the demo runs the real matcher.
//
// The demo never touches Deepgram, never asks for a token and never needs an
// account. In Chrome the browser sends the audio to its own speech service,
// which is why the page says "Uses your browser's speech recognition" beside
// the mic button. Nothing heard here is kept or sent anywhere by StatCast.
// =============================================================================

/** Made-up timings: the browser gives none. Each phrase gets its own stretch of time, so two phrases never look like one. */
const SECONDS_PER_PHRASE = 60;
const SECONDS_PER_WORD = 0.3;

/** "Whitford," -> "whitford". The matcher is written for Deepgram's plain lowercase words. */
export function plainWords(transcript: string): string[] {
  return transcript
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'\s-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);
}

/**
 * One phrase from the browser, as a Deepgram result. `phrase` counts phrases
 * from the start of listening. The same phrase heard again (a longer interim,
 * then the final) keeps the same word times, which is how the matcher knows
 * it has seen a name before.
 */
export function speechResults(transcript: string, isFinal: boolean, phrase: number): DeepgramResults {
  const from = phrase * SECONDS_PER_PHRASE;
  const words: DeepgramWord[] = plainWords(transcript).map((word, index) => ({
    word,
    start: from + index * SECONDS_PER_WORD,
    end: from + index * SECONDS_PER_WORD + SECONDS_PER_WORD * 0.8,
    confidence: 0.99,
  }));
  return {
    type: "Results",
    is_final: isFinal,
    speech_final: isFinal,
    start: from,
    duration: Math.max(SECONDS_PER_WORD, words.length * SECONDS_PER_WORD),
    channel: { alternatives: [{ transcript: words.map((each) => each.word).join(" "), confidence: 0.99, words }] },
  };
}

// The browser's speech recognition, as much of it as the demo uses. TypeScript's
// own library doesn't describe it, and Chrome still names it with a prefix.

interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  0: SpeechAlternative;
}
interface SpeechEvent {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechResult };
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionMaker = new () => Recognition;

function recognitionMaker(): RecognitionMaker | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: RecognitionMaker; webkitSpeechRecognition?: RecognitionMaker };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** True when this browser can listen at all. Browser only. */
export function canListen(): boolean {
  return recognitionMaker() !== null;
}

/**
 * Phrases heard so far on this page, across every time the mic was turned on.
 * The browser numbers a session's phrases from 0 again each time, and two
 * phrases with one number would get one time, which the matcher reads as the
 * same words heard twice.
 */
let phrasesBefore = 0;

export interface SpeechSession {
  stop(): void;
}

/**
 * Starts listening. `onResults` gets every phrase as the real board would,
 * with what was heard; `onEnd` runs once when listening stops, for any reason.
 * Returns null when the browser can't listen or refuses to start.
 */
export function startListening(handlers: {
  onResults: (results: DeepgramResults, heard: string) => void;
  onEnd: (why: "stopped" | "error") => void;
}): SpeechSession | null {
  const Maker = recognitionMaker();
  if (!Maker) return null;
  const recognition = new Maker();
  recognition.lang = "en-US";
  recognition.interimResults = true;
  recognition.continuous = true;
  let failed = false;
  const first = phrasesBefore;
  recognition.onresult = (event) => {
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const heard = result[0]?.transcript ?? "";
      phrasesBefore = Math.max(phrasesBefore, first + index + 1);
      handlers.onResults(speechResults(heard, result.isFinal, first + index), heard.trim());
    }
  };
  recognition.onerror = () => {
    failed = true;
  };
  recognition.onend = () => handlers.onEnd(failed ? "error" : "stopped");
  try {
    recognition.start();
  } catch {
    return null;
  }
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Already stopped.
      }
    },
  };
}
