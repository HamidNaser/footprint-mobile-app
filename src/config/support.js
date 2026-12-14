/**
 * 055 (specs/055-settings-and-account, User Story 2, FR-010): the one place the support
 * address lives on the phone. `HelpScreen`'s "Email us" button reads this and only this --
 * never a literal address inlined on the screen -- so there is exactly one place to set it, and
 * exactly one place that decides whether the button shows at all.
 *
 * Mirrors the web's `src/config/support.js` exactly (same constant name, same empty default),
 * but is its own separate file in this repo, not a module shared across repos.
 *
 * Empty until the product owner picks a real address (Owner task O1). Whatever reads it must
 * treat an empty string as "no address set" and hide anything that depends on it -- "Email us"
 * hidden, not shown pointing nowhere.
 */
export const SUPPORT_EMAIL = '';
