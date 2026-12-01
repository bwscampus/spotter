"use client";

import Link from "next/link";
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { clock } from "@/lib/auth/checkEmail";
import { FORGOT_PATH } from "@/lib/auth/paths";

// =============================================================================
// The pieces the sign-in forms share: the email and password fields, the big
// button, and the countdown. Each field is a real label and input, with its
// hint or error tied to it for screen readers.
// =============================================================================

const LABEL = "mb-1.5 block text-sm font-semibold";
const INPUT = "block h-12 w-full border-2 bg-white px-3 font-sb-sans text-[17px] text-sb-ink";
const border = (bad: boolean) => (bad ? "border-sb-stamp" : "border-sb-ink");

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">;

export function EmailField({ error, ...props }: InputProps & { error?: string | null }) {
  return (
    <div>
      <label htmlFor="auth-email" className={LABEL}>
        Email
      </label>
      <input
        id="auth-email"
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "auth-email-error" : undefined}
        className={`${INPUT} ${border(Boolean(error))}`}
        {...props}
      />
      {error && (
        <p id="auth-email-error" className="mt-1.5 mb-0 text-sm font-semibold text-sb-stamp">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * A password field with Show and Hide. `hint` is quiet help; `error` replaces
 * it in red. `forgot` adds the "Forgot password?" link beside the label.
 */
export function PasswordField({
  id = "auth-password",
  label = "Password",
  hint,
  error,
  forgot = false,
  invalid = false,
  ...props
}: InputProps & {
  id?: string;
  label?: string;
  hint?: string;
  error?: string | null;
  forgot?: boolean;
  /** Red border with no words under it: the alert above the form already says what is wrong. */
  invalid?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const note = error || hint;
  const bad = invalid || Boolean(error);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className={LABEL}>
          {label}
        </label>
        {forgot && (
          <Link href={FORGOT_PATH} className="-mt-3.5 -mb-2 inline-flex min-h-11 items-center text-sm font-medium text-sb-ink underline hover:text-sb-stamp">
            Forgot password?
          </Link>
        )}
      </div>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          maxLength={200}
          aria-invalid={bad ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`${INPUT} pr-[76px] ${border(bad)}`}
          {...props}
        />
        <button
          type="button"
          aria-pressed={shown}
          aria-label={shown ? "Hide the password" : "Show the password"}
          onClick={() => setShown(!shown)}
          className="absolute top-0.5 right-0.5 bottom-0.5 w-[70px] cursor-pointer border-0 border-l border-solid border-sb-ink bg-white text-sm font-semibold text-sb-ink"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 mb-0 text-sm leading-[1.4] ${error ? "font-semibold text-sb-stamp" : "text-sb-ink-3"}`}>
          {note}
        </p>
      )}
    </div>
  );
}

const BIG = "flex min-h-[50px] w-full items-center justify-center gap-2.5 border-0 px-[18px] font-sb-sans text-[17px] leading-none font-semibold text-white";

/** The form's one big button. While `busy` it can't be pressed twice. */
export function SubmitButton({ busy = false, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className={`${BIG} cursor-pointer bg-sb-stamp transition-[background-color] duration-150 ease-out not-disabled:hover:bg-sb-stamp-dark disabled:cursor-not-allowed disabled:bg-sb-ink-3`}
    >
      {busy ? "Working…" : children}
    </button>
  );
}

/**
 * Counts down to a time and says when it is reached. Returns the seconds
 * left, 0 once it is over. `until` is a clock time in milliseconds, or null.
 */
export function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return;
    // Once straight away: the clock this started with may be from before `until` was set.
    const first = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [until]);
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}

/** True once a clock time has passed. For clearing a countdown's end time when it is over. */
export function isOver(until: number | null): boolean {
  return until !== null && until <= Date.now();
}

/** Where the big button would be while sign-in is paused: it says how long is left and can't be pressed. */
export function PausedButton({ seconds }: { seconds: number }) {
  return (
    <div className={`${BIG} cursor-not-allowed bg-sb-ink-3`}>
      {/* The time changes every second, so it is not read out each time: the alert above has already said 15 minutes. */}
      <span aria-hidden="true">Try again in {clock(seconds)}</span>
      <span className="sr-only">Sign-in is paused. Wait, or reset your password.</span>
    </div>
  );
}
