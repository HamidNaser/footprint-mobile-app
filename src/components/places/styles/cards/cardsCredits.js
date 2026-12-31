/**
 * 082 T010 (US4 Acceptance 1, FR-016): the picture credits while the Cards style is drawn.
 *
 * Cards shows the approved state and city pictures on its group rows (design record 5.2, 8), which
 * Classic does not, so the credits list must name their creators too. This adds, after the credits
 * PlacesScreen already gives, the picture each state or city row on screen actually draws first
 * (`group.pictures.left[0].picture`), Wikimedia only, once each (by source page). Pure: the input
 * is never changed.
 *
 * @param {object[]} rows    the visible rows (visibleRows): only groups on screen count
 * @param {object[]} [credits] the credits already listed (the place photos on screen)
 * @returns {object[]} a new array: `credits`, then the state and city pictures, in row order
 */

// The same rule PlacesScreen uses: commons.wikimedia.org, any other *.wikimedia.org or *.wikipedia.org.
const WIKIMEDIA = /^https?:\/\/([^/]+\.)?(wikimedia|wikipedia)\.org\//i;

export function cardsCredits(rows, credits) {
  const out = [...(credits || [])];
  const seen = new Set(out.map((c) => c && c.sourceUrl).filter(Boolean));
  for (const row of rows || []) {
    if (!row || row.kind !== 'group') continue;
    const { type, pictures } = row.node || {};
    if (type !== 'state' && type !== 'city') continue;
    const first = pictures && pictures.left && pictures.left[0];
    const picture = first && first.picture;
    if (!picture || !picture.sourceUrl || !WIKIMEDIA.test(String(picture.sourceUrl))) continue;
    if (seen.has(picture.sourceUrl)) continue;
    seen.add(picture.sourceUrl);
    out.push(picture);
  }
  return out;
}

export default cardsCredits;
