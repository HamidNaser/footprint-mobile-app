// Shared test data for feature 025 (Places by region). Data only; every person is invented.
// Places are in the adapted Place shape (what adaptPlace in src/api/PlacesApi.js returns).
// prototypePlaces is the approved prototype's data; the exported expected numbers are the
// ones the owner approved (FR-022 / SC-004). edgePlaces holds the cases the prototype cannot show.

const PEOPLE = {
  me: { userId: 'user:me', avatar: 'https://example.test/avatars/me.jpg', relations: ['self'] },
  sami: { userId: 'user:sami', avatar: 'https://example.test/avatars/sami.jpg', relations: ['family'] },
  mum: { userId: 'user:mum', avatar: 'https://example.test/avatars/mum.jpg', relations: ['family'] },
  lina: { userId: 'user:lina', avatar: 'https://example.test/avatars/lina.jpg', relations: ['family', 'friend'] },
  omar: { userId: 'user:omar', avatar: 'https://example.test/avatars/omar.jpg', relations: ['friend'] },
  dana: { userId: 'user:dana', avatar: 'https://example.test/avatars/dana.jpg', relations: ['friend'] },
  // A relative without an account: counts nothing, has no picture.
  relative: { userId: 'member:r1', avatar: null, relations: ['family'] },
  // A family member with no picture, for the null-avatar edge case.
  nina: { userId: 'user:nina', avatar: null, relations: ['family'] },
};

const person = (key, memoryCount) => ({
  userId: PEOPLE[key].userId,
  avatar: PEOPLE[key].avatar,
  relations: [...PEOPLE[key].relations],
  memoryCount,
});

// counts: [[personKey, memoryCount], ...] in display order (viewer first).
const year = (y, counts) => {
  const people = counts.map(([key, n]) => person(key, n));
  return {
    year: y,
    people,
    avatars: people.map((p) => p.avatar).filter(Boolean),
    memoryCount: people.reduce((s, p) => s + p.memoryCount, 0),
    hasUntoldStory: false,
  };
};

const place = (id, name, subtitle, geography, years) => ({
  id,
  name,
  subtitle,
  image: `https://example.test/places/${id}.jpg`,
  photos: [`https://example.test/places/${id}.jpg`],
  location: { lat: 41.9, lng: 12.5 },
  iWasHere: false,
  geography,
  years,
});

const geo = (countryCode, country, region, city) => ({ countryCode, country, region, city });

const prototypePlaces = [
  place('p-colosseum', 'Colosseum', 'Rome, Lazio', geo('IT', 'Italy', 'Lazio', 'Rome'), [
    year(2023, [['me', 4], ['sami', 3]]),
    year(2019, [['me', 5], ['sami', 5], ['omar', 4]]),
  ]),
  place('p-trastevere', 'Trastevere', 'Rome, Lazio', geo('IT', 'Italy', 'Lazio', 'Rome'), [
    year(2019, [['me', 3], ['omar', 2]]),
  ]),
  place('p-ponte-vecchio', 'Ponte Vecchio', 'Florence, Tuscany', geo('IT', 'Italy', 'Tuscany', 'Florence'), [
    year(2021, [['me', 6], ['lina', 5]]),
  ]),
  place('p-oak-park', 'Oak Park', 'Overland Park, KS', geo('US', 'United States', 'Kansas', 'Overland Park'), [
    year(2026, [['me', 12], ['mum', 8]]),
    year(2023, [['me', 8], ['dana', 4]]),
  ]),
  place('p-union-station', 'Union Station', 'Kansas City, MO', geo('US', 'United States', 'Missouri', 'Kansas City'), [
    year(2024, [['me', 7], ['dana', 3], ['sami', 2]]),
  ]),
  place('p-citadel', 'Citadel', 'Amman', geo('JO', 'Jordan', null, 'Amman'), [
    year(2022, [['me', 6], ['mum', 6], ['sami', 4], ['relative', 0]]),
  ]),
  place('p-rainbow-street', 'Rainbow Street', 'Amman', geo('JO', 'Jordan', null, 'Amman'), [
    year(2022, [['me', 3], ['lina', 2]]),
  ]),
  place('p-lake-cabin', 'Lake cabin', '', null, [
    year(2020, [['me', 3], ['omar', 1]]),
  ]),
];

// Approved numbers (Everyone order: United States, Italy, Jordan, Other Locations).
const expectedCountryTotals = {
  everyone: { 'United States': 44, Italy: 37, Jordan: 21, 'Other Locations': 4 },
  family: { 'United States': 37, Italy: 31, Jordan: 21, 'Other Locations': 3 },
  friends: { 'United States': 34, Italy: 29, Jordan: 11, 'Other Locations': 4 },
};
// Colosseum 2019 per button.
const expectedColosseum2019 = { everyone: 14, family: 10, friends: 9 };
// Rome (Italy > Lazio > Rome), Everyone.
const expectedRomeEveryone = 26;

// ---- Edge cases the prototype cannot show. Country names never overlap prototypePlaces. ----
const edgePlaces = [
  // Friends flips the order of two cities: Everyone Alder 8 > Birch 7; Friends Birch 7 > Alder 2.
  place('e-alder', 'Alder Lodge', 'Alder, North', geo('FL', 'Flipland', 'North', 'Alder'), [
    year(2020, [['me', 2], ['sami', 6]]),
  ]),
  place('e-birch', 'Birch Hall', 'Birch, North', geo('FL', 'Flipland', 'North', 'Birch'), [
    year(2020, [['me', 3], ['omar', 4]]),
  ]),
  // A tie: two places, same city, equal counts -> ordered by name (Alpha Spot before Beta Spot).
  // Listed Beta first on purpose so a sort is needed.
  place('e-beta', 'Beta Spot', 'Tiecity, Mid', geo('TL', 'Tieland', 'Mid', 'Tiecity'), [
    year(2018, [['me', 5]]),
  ]),
  place('e-alpha', 'Alpha Spot', 'Tiecity, Mid', geo('TL', 'Tieland', 'Mid', 'Tiecity'), [
    year(2018, [['me', 5]]),
  ]),
  // Country and region but no city: the place sits directly under the region.
  // Includes a person with a null avatar (family, 2 memories); avatars omit her.
  place('e-rim', 'Rim Lookout', 'Rim', geo('CL', 'Cityless', 'Rim', null), [
    year(2017, [['me', 3], ['nina', 2]]),
  ]),
  // 2021 has only a friend (dropped under Family); 2020 has the viewer.
  place('e-old-mill', 'Old Mill', 'Yton, Yregion', geo('YL', 'Yearland', 'Yregion', 'Yton'), [
    year(2021, [['omar', 5]]),
    year(2020, [['me', 2]]),
  ]),
  // Two cities named Springfield in two different regions: they must not merge.
  place('e-spring-oh', 'Ohio Diner', 'Springfield, Ohio', geo('TW', 'Twinland', 'Ohio', 'Springfield'), [
    year(2016, [['me', 2]]),
  ]),
  place('e-spring-il', 'Illinois Museum', 'Springfield, Illinois', geo('TW', 'Twinland', 'Illinois', 'Springfield'), [
    year(2016, [['me', 3]]),
  ]),
];

const expectedEdge = {
  // Cities of Flipland > North, in order, per button: [cityName, count].
  flipCityOrder: {
    everyone: [['Alder', 8], ['Birch', 7]],
    family: [['Alder', 8], ['Birch', 3]],
    friends: [['Birch', 7], ['Alder', 2]],
  },
  tiePlaceOrder: ['Alpha Spot', 'Beta Spot'],
  noCity: { country: 'Cityless', region: 'Rim', place: 'Rim Lookout', everyone: 5 },
  friendOnlyYear: {
    place: 'Old Mill',
    everyoneYears: [2021, 2020],
    familyYears: [2020],
    friendsYears: [2021, 2020],
  },
  springfield: { country: 'Twinland', regions: ['Illinois', 'Ohio'], cityName: 'Springfield' },
  nullAvatarPerson: { place: 'Rim Lookout', userId: 'user:nina' },
};

module.exports = {
  prototypePlaces,
  edgePlaces,
  expectedCountryTotals,
  expectedColosseum2019,
  expectedRomeEveryone,
  expectedEdge,
};
