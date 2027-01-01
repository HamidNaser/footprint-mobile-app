import { regionInitials } from '../regionInitials';

const US = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO',
  Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID',
  Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA',
  Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN',
  Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV',
  'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY',
  'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR',
  Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD',
  Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA',
  'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY', 'District of Columbia': 'DC',
};
const CA = {
  Alberta: 'AB', 'British Columbia': 'BC', Manitoba: 'MB', 'New Brunswick': 'NB',
  'Newfoundland and Labrador': 'NL', 'Nova Scotia': 'NS', 'Northwest Territories': 'NT',
  Nunavut: 'NU', Ontario: 'ON', 'Prince Edward Island': 'PE', Quebec: 'QC', Saskatchewan: 'SK',
  Yukon: 'YT',
};
const AU = {
  'New South Wales': 'NSW', Victoria: 'VIC', Queensland: 'QLD', 'South Australia': 'SA',
  'Western Australia': 'WA', Tasmania: 'TAS', 'Northern Territory': 'NT',
  'Australian Capital Territory': 'ACT',
};

describe('regionInitials', () => {
  test('has 51 US, 13 Canadian and 8 Australian entries', () => {
    expect(Object.keys(US)).toHaveLength(51);
    expect(Object.keys(CA)).toHaveLength(13);
    expect(Object.keys(AU)).toHaveLength(8);
  });

  test.each(Object.entries(US))('US %s -> %s', (n, c) => expect(regionInitials('US', n)).toBe(c));
  test.each(Object.entries(CA))('CA %s -> %s', (n, c) => expect(regionInitials('CA', n)).toBe(c));
  test.each(Object.entries(AU))('AU %s -> %s', (n, c) => expect(regionInitials('AU', n)).toBe(c));

  test('examples from the spec', () => {
    expect(regionInitials('US', 'Missouri')).toBe('MO');
    expect(regionInitials('CA', 'Ontario')).toBe('ON');
    expect(regionInitials('AU', 'New South Wales')).toBe('NSW');
    expect(regionInitials('JO', 'Amman')).toBe('AM');
  });

  test('case and whitespace tolerant for name and country code', () => {
    expect(regionInitials('us', '  missouri ')).toBe('MO');
    expect(regionInitials('au', 'NEW SOUTH WALES')).toBe('NSW');
  });

  test('common variants', () => {
    expect(regionInitials('US', 'Washington, D.C.')).toBe('DC');
    expect(regionInitials('US', 'Washington DC')).toBe('DC');
    expect(regionInitials('CA', 'Québec')).toBe('QC');
    expect(regionInitials('CA', 'Yukon Territory')).toBe('YT');
    expect(regionInitials('CA', 'Newfoundland & Labrador')).toBe('NL');
  });

  test('a code only applies to its own country', () => {
    expect(regionInitials('GB', 'Victoria')).toBe('VI');
    expect(regionInitials('CA', 'Victoria')).toBe('VI');
    expect(regionInitials('US', 'Ontario')).toBe('ON');
    expect(regionInitials('JO', 'Washington')).toBe('WA');
    expect(regionInitials(undefined, 'New York')).toBe('NY');
  });

  test('first letters of the first two words, skipping small words', () => {
    expect(regionInitials('GB', 'North Yorkshire')).toBe('NY');
    expect(regionInitials('FR', 'Île de France')).toBe('ÎF');
    expect(regionInitials('ES', 'Castilla la Mancha')).toBe('CM');
    expect(regionInitials('AE', 'Abu Dhabi')).toBe('AD');
    expect(regionInitials('XX', 'Region of the Lakes and Hills')).toBe('RL');
    expect(regionInitials('XX', 'Tel Aviv District')).toBe('TA');
  });

  test('one-word names give two letters', () => {
    expect(regionInitials('JO', 'Amman')).toBe('AM');
    expect(regionInitials('JO', 'x')).toBe('X');
  });

  test('all-skipped words fall back to first two letters', () => {
    expect(regionInitials('XX', 'of the')).toBe('OF');
    expect(regionInitials('XX', 'The')).toBe('TH');
  });

  test('Arabic gives its first two letters', () => {
    expect(regionInitials('JO', 'عمان')).toBe('عم');
  });

  test('does not split surrogate pairs', () => {
    expect(regionInitials('XX', '𝒜𝒷𝒸')).toBe('𝒜𝒷');
  });

  test('empty, blank or missing gives empty string', () => {
    expect(regionInitials('US', '')).toBe('');
    expect(regionInitials('US', '   ')).toBe('');
    expect(regionInitials('US')).toBe('');
    expect(regionInitials('US', null)).toBe('');
  });
});
