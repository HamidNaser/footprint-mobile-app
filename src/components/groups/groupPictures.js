/**
 * 075 -- a group's picture: one of 30 emoji, one of 16 icons, or its initials (the default).
 *
 * The keys equal the contract's list (specs/075-group-pictures/contracts/groups-picture.md) and the
 * website's copy, in the order of the approved chooser. Initials are worked out from the group's
 * current name every time and never stored. A key no longer in the list shows initials (FR-015).
 */

const EMOJI_LABELS = {'house': 'House', 'family': 'Family', 'heart': 'Heart', 'tree': 'Tree', 'books': 'Books', 'coffee': 'Coffee', 'party': 'Party', 'soccer': 'Football', 'music': 'Music', 'plane': 'Plane', 'pizza': 'Pizza', 'dog': 'Dog', 'cat': 'Cat', 'sunflower': 'Sunflower', 'star': 'Star', 'cake': 'Cake', 'search': 'Magnifying glass', 'beach': 'Beach', 'palette': 'Paint palette', 'gamepad': 'Game controller', 'bicycle': 'Bicycle', 'graduation': 'Graduation cap', 'yarn': 'Yarn', 'globe': 'Globe', 'boot': 'Hiking boot', 'wine': 'Wine', 'film': 'Film', 'rainbow': 'Rainbow', 'fire': 'Fire', 'clover': 'Clover'};
const emoji = (name, glyph) => ({ key: `emoji:${name}`, label: EMOJI_LABELS[name], glyph });

export const EMOJI_PICTURES = [
  emoji('house', '🏠'), emoji('family', '👨‍👩‍👧'), emoji('heart', '❤️'), emoji('tree', '🌳'), emoji('books', '📚'),
  emoji('coffee', '☕'), emoji('party', '🎉'), emoji('soccer', '⚽'), emoji('music', '🎵'), emoji('plane', '✈️'),
  emoji('pizza', '🍕'), emoji('dog', '🐶'), emoji('cat', '🐱'), emoji('sunflower', '🌻'), emoji('star', '⭐'),
  emoji('cake', '🎂'), emoji('search', '🔍'), emoji('beach', '🏖️'), emoji('palette', '🎨'), emoji('gamepad', '🎮'),
  emoji('bicycle', '🚲'), emoji('graduation', '🎓'), emoji('yarn', '🧶'), emoji('globe', '🌍'), emoji('boot', '🥾'),
  emoji('wine', '🍷'), emoji('film', '🎬'), emoji('rainbow', '🌈'), emoji('fire', '🔥'), emoji('clover', '🍀'),
];

const ICON_LABELS = {'people': 'People', 'heart': 'Heart', 'home': 'Home', 'book': 'Book', 'paw': 'Paw', 'restaurant': 'Restaurant', 'ball': 'Ball', 'music': 'Music note', 'plane': 'Plane', 'leaf': 'Leaf', 'camera': 'Camera', 'graduation': 'Graduation cap', 'briefcase': 'Briefcase', 'cup': 'Cup', 'star': 'Star', 'sprout': 'Sprout'};
const icon = (name, family, glyphName) => ({ key: `icon:${name}`, label: ICON_LABELS[name], family, name: glyphName });

export const ICON_PICTURES = [
  icon('people', 'Ionicons', 'people'), icon('heart', 'Ionicons', 'heart'), icon('home', 'Ionicons', 'home'),
  icon('book', 'Ionicons', 'book'), icon('paw', 'MaterialCommunityIcons', 'paw'),
  icon('restaurant', 'Ionicons', 'restaurant'), icon('ball', 'Ionicons', 'football'),
  icon('music', 'Ionicons', 'musical-notes'), icon('plane', 'Ionicons', 'airplane'), icon('leaf', 'Ionicons', 'leaf'),
  icon('camera', 'Ionicons', 'camera'), icon('graduation', 'Ionicons', 'school'),
  icon('briefcase', 'Ionicons', 'briefcase'), icon('cup', 'Ionicons', 'cafe'), icon('star', 'Ionicons', 'star'),
  icon('sprout', 'MaterialCommunityIcons', 'sprout'),
];

/** `{ kind: 'emoji', glyph }`, `{ kind: 'icon', family, name }`, or null (= show initials). */
export function parsePicture(key) {
  if (typeof key !== 'string' || !key) return null;
  const e = EMOJI_PICTURES.find((p) => p.key === key);
  if (e) return { kind: 'emoji', glyph: e.glyph };
  const i = ICON_PICTURES.find((p) => p.key === key);
  if (i) return { kind: 'icon', family: i.family, name: i.name };
  return null;
}

// What can be drawn as a name's first mark: a letter, a digit, or an emoji.
// An emoji is taken whole: a modifier or FE0F, ZWJ sequences (family), flags (two regional indicators).
const DRAWABLE = /^(?:[\p{L}\p{N}]|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)/u;

function firstMark(word) {
  for (let i = 0; i < word.length; ) {
    const rest = word.slice(i);
    const m = DRAWABLE.exec(rest);
    if (m) return m[0].toUpperCase();
    i += String.fromCodePoint(rest.codePointAt(0)).length;
  }
  return null;
}

/**
 * First mark of the first word and of the last word (one for a one-word name); null when nothing
 * is drawable (the caller then shows the neutral group icon).
 */
export function initials(name) {
  const marks = String(name ?? '').trim().split(/\s+/).map(firstMark).filter(Boolean);
  if (marks.length === 0) return null;
  return marks.length === 1 ? marks[0] : marks[0] + marks[marks.length - 1];
}
