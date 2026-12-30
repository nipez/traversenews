"use client";

import { useState, type FormEvent } from "react";
import {
  SIGNUP_PITCHES,
  type SignupPitch,
  type SignupPitchKey,
} from "@/lib/signup-pitches";

export function MorningScanSignup({
  variant = "sidebar",
  pitch,
  hed,
  dek,
  headline,
}: {
  variant?: "sidebar" | "box" | "inline" | "teal" | "page" | "banner" | "sources-banner";
  /** Named page pitch from SIGNUP_PITCHES. */
  pitch?: SignupPitchKey;
  /** Override headline (wins over pitch). */
  hed?: string;
  /** Override dek (wins over pitch). */
  dek?: string;
  /** Override headline (used by /sources banner). */
  headline?: string;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "ok" | "err">("idle");
  const [message, setMessage] = useState("");

  const fromPitch: SignupPitch | null = pitch ? SIGNUP_PITCHES[pitch] : null;
  const title = hed?.trim() || fromPitch?.hed || "The morning scan";
  const blurb =
    dek?.trim() ||
    fromPitch?.dek ||
    "The whole town in one email — weekdays and Saturdays.";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("idle");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Could not subscribe");
      setStatus("ok");
      setMessage("You're on the list.");
      setEmail("");
    } catch (err) {
      setStatus("err");
      setMessage(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  if (variant === "sources-banner") {
    return (
      <section className="sources-signup-banner">
        <h2 className="sources-signup-hed">
          {headline ?? "Get all of these in one email every morning"}
        </h2>
        <form onSubmit={onSubmit} className="sources-signup-form">
          <input
            className="input"
            type="email"
            required
            placeholder="Your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email"
          />
          <button type="submit" className="sources-signup-btn">
            Join
          </button>
        </form>
        {status !== "idle" ? (
          <p
            className={`sources-signup-status ${status === "ok" ? "is-ok" : "is-err"}`}
          >
            {message}
          </p>
        ) : (
          <p className="sources-signup-note">
            Weekdays and Saturdays.{" "}
            <a href="/email">Read this morning&apos;s letter</a>
          </p>
        )}
      </section>
    );
  }

  if (variant === "page") {
    return (
      <section id="signup" className="email-join">
        <form onSubmit={onSubmit} className="email-join-form">
          <input
            className="input"
            type="email"
            required
            placeholder="Your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email"
          />
          <button type="submit" className="btn-teal shrink-0">
            Join
          </button>
        </form>
        {status !== "idle" ? (
          <p
            className={`mt-2 text-sm ${status === "ok" ? "text-teal" : "text-red-700"}`}
          >
            {message}
          </p>
        ) : null}
      </section>
    );
  }

  if (variant === "banner") {
    return (
      <section id="signup" className="signup-banner">
        <div className="signup-banner-copy">
          <h2 className="signup-banner-hed">{title}</h2>
          <p className="signup-banner-dek">{blurb}</p>
        </div>
        <form onSubmit={onSubmit} className="signup-banner-form">
          <input
            className="input"
            type="email"
            required
            placeholder="Your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email"
          />
          <button type="submit" className="signup-banner-join">
            Join
          </button>
        </form>
        {status !== "idle" ? (
          <p
            className={`signup-banner-status ${status === "ok" ? "ok" : "err"}`}
          >
            {message}
          </p>
        ) : (
          <p className="signup-banner-more">
            <a href="/email">Read this morning&apos;s letter</a>
          </p>
        )}
      </section>
    );
  }

  if (variant === "teal") {
    return (
      <section id="signup" className="signup-teal">
        <h2 className="font-display text-lg font-black tracking-tight">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed opacity-90">{blurb}</p>
        <form onSubmit={onSubmit} className="mt-3 flex gap-2">
          <input
            className="input"
            type="email"
            required
            placeholder="Your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Email"
          />
          <button
            type="submit"
            className="shrink-0 border border-ink bg-paper px-3 text-sm font-extrabold text-ink uppercase"
          >
            Join
          </button>
        </form>
        {status !== "idle" ? (
          <p className="mt-2 text-sm opacity-90">{message}</p>
        ) : null}
      </section>
    );
  }

  const wrap =
    variant === "box"
      ? "border border-ink bg-paper-2 p-4"
      : variant === "inline"
        ? ""
        : "border border-ink p-4";

  return (
    <section id="signup" className={wrap}>
      <h2 className="font-display text-xl font-black tracking-tight text-ink">
        {title}
      </h2>
      <p className="mt-2 font-serif text-sm leading-relaxed text-muted-2">
        {blurb}
      </p>
      <form onSubmit={onSubmit} className="mt-3 flex gap-2">
        <input
          className="input"
          type="email"
          required
          placeholder="Your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="Email"
        />
        <button type="submit" className="btn-teal shrink-0">
          Join
        </button>
      </form>
      {status !== "idle" ? (
        <p
          className={`mt-2 text-sm ${status === "ok" ? "text-teal" : "text-red-700"}`}
        >
          {message}
        </p>
      ) : (
        <p className="mt-2 text-sm">
          <a
            href="/email"
            className="font-bold text-teal underline-offset-2 hover:underline"
          >
            Read this morning&apos;s letter
          </a>
        </p>
      )}
    </section>
  );
}
