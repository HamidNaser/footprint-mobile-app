/**
 * 103 T004 guard (FR-005): the phone no longer loads the website book cover for colours. The three
 * cover modules are deleted, and nothing under src/ (nor jest.setup.js) may import them again.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../../..');
const DELETED = [
  'src/services/CoverColourService.js',
  'src/hooks/useCoverColour.js',
  'src/theme/coverColour.js',
];
// A module path ending in one of the deleted names, in an import / require / jest.mock.
const REFERENCE = /(CoverColourService|useCoverColour|theme\/coverColour|\.\/coverColour|\.\.\/coverColour)['"]/;

const tracked = () => execFileSync('git', ['ls-files', 'src', 'jest.setup.js'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').filter((f) => /\.(js|jsx|ts|tsx)$/.test(f));

describe('103 T004: no book cover on the phone', () => {
  it.each(DELETED)('%s does not exist', (file) => {
    expect(fs.existsSync(path.join(ROOT, file))).toBe(false);
  });

  it('no file under src/ or jest.setup.js refers to a deleted cover module', () => {
    const offenders = tracked()
      .filter((f) => f !== 'src/theme/__tests__/noCoverOnPhone.test.js')
      .filter((f) => fs.existsSync(path.join(ROOT, f)))
      .filter((f) => REFERENCE.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
    expect(offenders).toEqual([]);
  });
});
