/**
 * 053 T018 (research R11, FR-012): `src/data/placesData.js` held invented people, memories and
 * questions for the Places feature. Task 16 moved the one real piece (`INTERVIEW_QUESTIONS`) out
 * to `src/utils/interviewQuestions.js`; this task deletes what was left, and every file that used
 * to import from it (`PlacesScreen.js`, `MemoryCard.js`, `MemoryDetailModal.js`,
 * `YearMemoriesModal.js`).
 *
 * This replaces the old `placesData.filters.test.js`, which asserted `PLACE_FILTERS`' order --
 * real UI configuration, not mock data, now living inline in `PlacesScreen.js` instead. That
 * assertion belongs to `PlacesScreen.js` going forward, not to a file that no longer exists.
 *
 * Guards against the file -- or an import of it -- ever coming back.
 */
import fs from 'fs';
import path from 'path';

const PLACES_DATA_PATH = path.join(__dirname, '..', 'placesData.js');

describe('src/data/placesData.js', () => {
  it('does not exist on disk', () => {
    expect(fs.existsSync(PLACES_DATA_PATH)).toBe(false);
  });

  it('cannot be imported', () => {
    expect(() => require('../placesData')).toThrow();
  });
});
