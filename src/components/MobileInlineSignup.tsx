import { MorningScanSignup } from "@/components/MorningScanSignup";
import type { SignupPitchKey } from "@/lib/signup-pitches";

/** Compact morning-email signup shown after main content on small screens. */
export function MobileInlineSignup({
  pitch,
}: {
  pitch?: SignupPitchKey;
}) {
  return (
    <div className="mobile-inline-signup">
      <MorningScanSignup variant="teal" pitch={pitch} />
    </div>
  );
}
