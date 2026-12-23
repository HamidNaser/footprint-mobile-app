// Fixed soft drawings for places with no photo (FR-023: hand-made, never AI-generated).
// PNGs because the app has no SVG library. Stand-ins pending the owner's final set (T037); see README.md.
const DRAWINGS = {
  city: require('./city.png'),
  state: require('./state.png'),
  house: require('./house.png'),
  park: require('./park.png'),
  shop: require('./shop.png'),
  building: require('./building.png'),
  generic: require('./generic.png'),
};

/** Image source for a place kind; unknown or missing kinds get the generic drawing. */
export function placeDrawing(kind) {
  return Object.prototype.hasOwnProperty.call(DRAWINGS, kind) ? DRAWINGS[kind] : DRAWINGS.generic;
}
