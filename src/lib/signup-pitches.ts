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
    dek: "Get morning TC headlines at 8am — weekdays and Saturdays.",
  },
  schools: {
    hed: "Morning scan for parents",
    dek: "Get snow days and morning TC headlines at 8am.",
  },
  shows: {
    hed: "Morning scan for nights out",
    dek: "Get weekend showtimes and morning TC headlines.",
  },
  sports: {
    hed: "Morning scan for sports",
    dek: "Get local scores and morning TC headlines.",
  },
  alerts: {
    hed: "Morning scan for alerts",
    dek: "Get local alerts and morning TC headlines.",
  },
  story: {
    hed: "The morning scan",
    dek: "Get the next morning’s TC headlines at 8am.",
  },
} as const satisfies Record<string, SignupPitch>;

export type SignupPitchKey = keyof typeof SIGNUP_PITCHES;
