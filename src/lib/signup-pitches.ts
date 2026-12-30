/**
 * Page-specific morning-email signup pitches.
 * Plain local value props — no marketing fluff.
 */

export type SignupPitch = {
  hed: string;
  dek: string;
};

export const SIGNUP_PITCHES = {
  home: {
    hed: "The morning scan",
    dek: "One free email at 8am — local headlines, alerts, and what’s on. Weekdays and Saturdays.",
  },
  schools: {
    hed: "Morning scan for parents",
    dek: "Snow days, school notes, and morning headlines — one free email at 8am.",
  },
  shows: {
    hed: "Morning scan for nights out",
    dek: "Showtimes and morning headlines in one free email — weekdays and Saturdays.",
  },
  sports: {
    hed: "Morning scan for sports",
    dek: "Local scores and morning headlines — one free email at 8am.",
  },
  alerts: {
    hed: "Morning scan for alerts",
    dek: "Road closures, weather, and morning headlines — one free email at 8am.",
  },
  story: {
    hed: "Get this in your inbox",
    dek: "Tomorrow’s local headlines at 8am — free, weekdays and Saturdays.",
  },
  sources: {
    hed: "All of these, one email",
    dek: "We read the local newsrooms — you get one free morning scan at 8am.",
  },
  archive: {
    hed: "Get this every morning",
    dek: "Free. Weekdays and Saturdays at 8am. Unsubscribe anytime.",
  },
} as const satisfies Record<string, SignupPitch>;

export type SignupPitchKey = keyof typeof SIGNUP_PITCHES;
