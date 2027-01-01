import fs from 'fs';
import path from 'path';
import { flagImage, FLAG_CODES } from '../flagImages';

const FLAGS_DIR = path.join(__dirname, '..', '..', '..', 'assets', 'flags');

describe('flagImage', () => {
  it('returns an image for valid codes in either case', () => {
    expect(flagImage('IT')).not.toBeNull();
    expect(flagImage('it')).not.toBeNull();
    expect(flagImage('Jo')).not.toBeNull();
    expect(flagImage('US')).toBe(flagImage('us'));
  });

  it.each(['XX', 'ZZ', 'EU', 'UN', 'xx', 'eu'])('returns null for the non-country %s', (c) => {
    expect(flagImage(c)).toBeNull();
  });

  it.each([null, undefined, 42, {}, '', 'I', 'ITA', '1A', 'I1', 'gb-eng', ' IT'])(
    'returns null for invalid input %p',
    (c) => {
      expect(flagImage(c)).toBeNull();
    },
  );

  it('has a file for every map entry and an entry for every file', () => {
    const files = fs
      .readdirSync(FLAGS_DIR)
      .filter((f) => f.endsWith('.png'))
      .map((f) => f.replace(/\.png$/, ''))
      .sort();
    expect([...FLAG_CODES].sort()).toEqual(files);
    expect(files.length).toBeGreaterThan(200);
    FLAG_CODES.forEach((c) => expect(flagImage(c)).not.toBeNull());
  });
});
