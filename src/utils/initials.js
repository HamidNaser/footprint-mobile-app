// Moved out of Avatar.js (094-Q1) so the New Timeline faces draw the same initials in their own
// white-on-gradient circle.

/** First and last initials — "Akram Naser" becomes AN, "Reem" becomes R. */
export function initialsFor(name) {
  const words = (name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';

  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}
