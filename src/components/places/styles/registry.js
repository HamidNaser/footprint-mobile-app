/**
 * 082 T004 -- the Places style registry.
 *
 * A style is `{ id, label, List }`. `List` is the style's list component; Classic's `List` is
 * null, meaning "PlacesScreen draws today's list exactly as it always has". An id the app does
 * not know (an older app, a style later removed) or one not registered yet reads as Classic.
 *
 * Adding a style today takes: its folder's `registerPlacesStyle(...)` call (in the folder's
 * index.js), the import line for that folder in the "style registrations" block of
 * `PlacesScreen.js` and again in `ScreenStylesScreen.js`, an id in `PLACES_STYLES`
 * (services/ScreenStylesService.js), and -- only if the style draws its own pictures -- its own
 * credits, as Cards has (`cards/cardsCredits.js`). Nothing about the other styles changes (FR-004).
 *
 * ---------------------------------------------------------------------------------------------
 * The props contract: what PlacesScreen passes to a style's `List`
 * ---------------------------------------------------------------------------------------------
 * The List is drawn only when there is something to show (loading, "couldn't load", empty and
 * "nothing matches" are drawn by PlacesScreen itself, in whatever style). It sits inside the
 * screen's own scroll view, so it must not scroll by itself. Who sees what is already decided
 * by the time the List gets its props (SC-007): it only draws, it never filters or fetches.
 *
 * @typedef {object} PlacesStyleListProps
 * @property {object}   tree          The built tree, after audience filter, search and sort
 *                                    (`buildPlacesTree` in utils/placesTree.js).
 * @property {object[]} rows          `visibleRows(tree, openKeys)`: the open path, in order. A row
 *                                    is `{ kind:'group', key, depth, node }` or
 *                                    `{ kind:'place', key, depth, node }` where `node.place` is
 *                                    the place and `node.years` its year rows.
 * @property {object[]} drawnRows     `groupPlaceRuns(rows)`: as `rows`, with an open city's own
 *                                    places gathered into `{ kind:'tray', key, parentKey, depth,
 *                                    places }` rows. Classic draws these.
 * @property {Set<string>} openKeys   Open group keys (country / state / city headings). Shared
 *                                    with Classic, so switching style keeps what is open.
 * @property {(key: string) => void} onToggleGroup  Toggle one group. Does nothing while
 *                                    `searching` (the tree is shown opened to the matches).
 * @property {boolean}  searching     Search text is present: groups are drawn open, not toggleable.
 * @property {Set<string>} openPlaceIds  Ids of addresses (places) that are open. Several at once
 *                                    (FR-010); used only by the new styles. Ids no longer listed
 *                                    are simply not drawn.
 * @property {(placeId: string) => void} onTogglePlaceOpen  Toggle just that one address (the
 *                                    arrow). The rest of the card calls `onPlacePress`.
 * @property {(place: object) => void} onPlacePress  Tap on the address / card: opens the detail
 *                                    view, as in Classic. Pass the place (`row.node.place`).
 * @property {(place: object, year: object) => void} onYearPress  Tap on a year: opens that
 *                                    year's memories, as in Classic.
 * @property {string|null} selectedPlaceId  Id of the place whose detail was last opened
 *                                    (Classic's "selected" highlight; a style may ignore it).
 * @property {object[]} pictures      The approved place pictures that came with the list.
 * @property {object[]} credits       The Wikimedia picture credits for the pictures on screen.
 * @property {() => void} onShowCredits  Opens the credits list. PlacesScreen draws the
 *                                    "Place pictures: credits" link under the List, so a style
 *                                    need not draw its own.
 * @property {object|null} viewer     The signed-in user (`useAuth().user`), for "you" cues.
 * @property {'white'|'dark'} themeName  The look, for `placesStyleColours(themeName, style)`.
 * @property {'everyone'|'family'|'friends'} button  The audience button, already applied.
 */

const CLASSIC = Object.freeze({ id: 'classic', label: 'Classic', List: null });

// Registration order; Classic is always first and cannot be replaced or removed.
const styles = new Map([[CLASSIC.id, CLASSIC]]);

/** Register (or replace, keeping its place in the order) one style. Classic is not replaceable. */
export function registerPlacesStyle(entry) {
  if (!entry || typeof entry.id !== 'string' || entry.id === CLASSIC.id) return;
  styles.set(entry.id, Object.freeze({ id: entry.id, label: entry.label ?? entry.id, List: entry.List ?? null }));
}

/** Remove one style (tests, or a style being retired). Classic stays. */
export function unregisterPlacesStyle(id) {
  if (id !== CLASSIC.id) styles.delete(id);
}

/** The registered style for `id`; Classic for anything unknown or not registered. */
export function getPlacesStyle(id) {
  return styles.get(id) || CLASSIC;
}

/** Every registered style, Classic first, then in registration order. */
export function listPlacesStyles() {
  return [...styles.values()];
}
