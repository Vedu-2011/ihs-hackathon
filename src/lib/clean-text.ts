// One line of typed text (a guest's, a restaurant's or a menu item's name), made safe to show.
// Browser-safe: the forms and the server use the same rule.

// Control characters, zero-width spaces, and marks that flip the text direction of whatever comes
// after them on the host's screen. The joiners U+200C and U+200D stay: Persian, Hindi and family
// emoji need them. Tabs and line breaks are left for the next step, which makes them a space.
const HIDDEN = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\p{Cs}]/gu;
// Invisible copies of the alphabet. Only the England, Scotland and Wales flags use them.
const TAGS = /(\u{1f3f4}[\u{e0020}-\u{e007f}]+)|[\u{e0000}-\u{e007f}]/gu;
// Anything a person can see: not a space, control, lone accent, or a "blank letter".
const VISIBLE = /[^\p{C}\p{M}\p{Z}\u115f\u1160\u2800\u3164\uffa0]/u;

// "" when there is nothing to see.
export function cleanLine(text: string): string {
  const line = text.replace(HIDDEN, "").replace(TAGS, "$1").replace(/\s+/g, " ").trim();
  return VISIBLE.test(line) ? line : "";
}
