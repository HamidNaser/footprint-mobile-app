/**
 * 067 T036 (RED for T037): a memory's own time of day, kept on the phone (FR-008, research R7).
 *
 * <p>
 * `research.md` R7: "the local store and the repository ignore a changed date today, so it needs
 * real work" -- and time of day does not even have a column to ignore. `CaptureScreen.js` (T033)
 * already reads `memory.entry.time` when an edit opens and sends `time: editTime` -- a
 * `{hour, minute}` civil time (`src/utils/timeOfDay.js`'s own shape, never a `Date` -- see that
 * file's header and CLAUDE.md's "A civil date is a day, not an instant") -- when a time is picked.
 * Nothing downstream can answer either call: `journal_entries` has no column for it,
 * `DatabaseService._mapEntryRow` never reads one back, and `JournalApi._formatEntryForApi` never
 * puts one on the wire. The backend already accepts it (060, FR-003/4/5): `timeOfDay`, "HH:mm",
 * 24-hour and zero-padded (`TimeOfDayFormat.IsValid`), on both
 * `UpdateJournalEntryRequest.TimeOfDay` and its sync twin `UpdateSyncEntry.TimeOfDay` -- and its own
 * doc comment warns "the phone does not know this field yet", which is exactly this gap.
 * </p>
 *
 * <p>
 * This file pins the lowest layer only: a column exists, ships as a migration (every phone in the
 * wild is on an earlier version -- the same trap v4 through v13 exist to avoid), and is nullable
 * with no default (a memory has no time until somebody picks one; NULL means "not set", not
 * "midnight"). The round trip through `DatabaseService` and `JournalApi` is covered where those
 * files' own tests already live (`JournalRepository.dateTimePlace.test.js`,
 * `JournalApi.dateTimePlace.test.js`) -- this file cannot run either, because both reach
 * `AsyncStorage`/`expo-sqlite` and throw the moment they load under jest outside their own real-
 * SQLite harness (the same compromise `entryDatePrecisionSchema.test.js` and `photo_metadata`'s
 * tests make, for the same reason), so its "round trip" checks are source assertions like that
 * file's, not behaviour.
 * </p>
 */

import fs from 'fs';
import path from 'path';
import { CREATE_TABLES, SCHEMA_VERSION } from './schema';
import { migrations } from './migrations';

const source = (relative) => fs.readFileSync(path.join(__dirname, relative), 'utf8');

/** Column names declared in a CREATE TABLE statement. */
function columnsOf(sql) {
  const body = sql.slice(sql.indexOf('(') + 1, sql.lastIndexOf(')'));
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^(FOREIGN KEY|PRIMARY KEY|UNIQUE|CHECK)\b/i.test(line))
    .map((line) => line.split(/\s+/)[0])
    .filter(Boolean);
}

/** The migration that adds the column, found by what it does rather than by its position. */
const adding = () =>
  migrations.find((m) => m.up.some((sql) => typeof sql === 'string' && /time_of_day/i.test(sql)));

describe('journal_entries.time_of_day', () => {
  it('is declared, so a fresh install has it', () => {
    expect(columnsOf(CREATE_TABLES.journal_entries)).toContain('time_of_day');
  });

  it('is nullable with no default -- a memory has no time until somebody picks one', () => {
    // Unlike date_precision (defaulted to 'day' because every existing row WAS dated to the
    // day), there is no honest default for a time nobody ever set: 'midnight' would be a guess
    // wearing the shape of a fact, exactly what FR-013c's date-precision column exists to avoid
    // for dates.
    expect(CREATE_TABLES.journal_entries).toMatch(/time_of_day\s+TEXT(?!\s+NOT\s+NULL)/i);
  });

  it('ships as a migration, so an installed app gains it rather than missing it', () => {
    // Every phone in the wild is on v13. A column that appears only in CREATE_TABLES reaches
    // fresh installs and nobody else -- the trap v5 through v13 each had to avoid.
    expect(adding()).toBeDefined();
    expect(adding().up.join('\n')).toMatch(/ALTER TABLE journal_entries[\s\S]*time_of_day/i);
  });

  it('moves the schema version on, so the migration actually runs', () => {
    expect(adding().version).toBeLessThanOrEqual(SCHEMA_VERSION);
    // v13 (shared_with) has shipped; this column can only land above it.
    expect(adding().version).toBeGreaterThan(13);
  });

  it('backfills nothing, because there is nothing to backfill', () => {
    expect(adding().up.join('\n')).not.toMatch(/UPDATE journal_entries/i);
  });
});

/**
 * A column nothing writes to is worse than no column: it looks like the feature is there.
 * Source assertions for the same reason `entryDatePrecisionSchema.test.js`'s round-trip
 * describe block gives: `DatabaseService` and `JournalApi` both reach native modules that
 * throw under plain jest.
 */
describe('time_of_day round trip', () => {
  it('is written when a local entry is inserted', () => {
    const service = source('../services/DatabaseService.js');
    const insert = service.slice(service.indexOf('INSERT INTO journal_entries'));
    expect(insert.slice(0, 500)).toContain('time_of_day');
  });

  it('is written when an edit updates it', () => {
    // `updateEntry`'s field list, not `insertEntry`'s -- an edit that changes the time must be
    // able to write the column, or `JournalRepository.update`'s `updates.time` has nowhere to go.
    const service = source('../services/DatabaseService.js');
    const updateMethod = service.slice(service.indexOf('async updateEntry'));
    expect(updateMethod.slice(0, 3000)).toContain('time_of_day');
  });

  it('is read back as entry.time, a {hour, minute} civil time, never a Date', () => {
    // `_mapEntryRow` is what the push path and every screen read an entry back through; a column
    // written and never mapped here never reaches a screen or the wire -- this file's own most
    // repeated failure (see the comment above `shareState`/`serverUpdatedAt` in that method).
    const service = source('../services/DatabaseService.js');
    const mapMethod = service.slice(service.indexOf('_mapEntryRow(row)'));
    expect(mapMethod.slice(0, 2500)).toMatch(/time:\s*[\s\S]*row\.time_of_day/);
  });

  it('is sent on the wire as timeOfDay, "HH:mm" -- the format the backend already validates', () => {
    const api = source('../api/JournalApi.js');
    const formatMethod = api.slice(api.indexOf('_formatEntryForApi(entry)'));
    expect(formatMethod.slice(0, 2000)).toContain('timeOfDay');
  });
});
