/**
 * Task 4: EventFormScreen reads an existing event's date as its civil day.
 *
 * Tests that buildInitialForm correctly parses event.date as a local civil date,
 * not shifted by timezone (US1 Acceptance Scenario 4: editing without changing the day).
 */
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-video', () => ({ VideoView: () => null, useVideoPlayer: () => ({}) }));
jest.mock('expo-video-thumbnails', () => ({}));
jest.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{}, jest.fn()], useMicrophonePermissions: () => [{}, jest.fn()] }));
jest.mock('@react-native-community/datetimepicker', () => () => null);

import { buildInitialForm } from '../EventFormScreen';
import { toDateKey, parseDateKey } from '../../utils/journalDate';

describe('EventFormScreen date handling (FR-002, US1 Scenario 4)', () => {
  describe('buildInitialForm with event.date', () => {
    it('parses event.date as a local civil day, not shifted by timezone', () => {
      // Editing an event dated 2027-01-16 (a date-only string from the server).
      // This test runs in America/Los_Angeles (UTC-8), so new Date('2027-01-16')
      // would parse as UTC midnight 2027-01-16T00:00:00Z, which is 2027-01-15 20:00:00 PST.
      // The bug: calling new Date(event.date) would then read back as the 15th.
      // The fix: parseDateKey(toDateKey(event.date)) preserves the civil day.
      const form = buildInitialForm({
        date: '2027-01-16',
        title: 'Test Event',
        location: {},
      });

      // Assert the resulting form.date is a Date representing January 16 locally.
      expect(form.date.getFullYear()).toBe(2027);
      expect(form.date.getMonth()).toBe(0); // January is month 0
      expect(form.date.getDate()).toBe(16);
    });

    it('round-trips: editing without touching the day re-saves the same date', () => {
      // This test verifies the full acceptance scenario:
      // 1. Server sends event.date = '2027-01-16'
      // 2. buildInitialForm loads it into form.date (a Date object)
      // 3. The form is saved back via toDateKey(form.date)
      // 4. The result is still '2027-01-16' (not shifted to 15th or 17th)

      const serverDate = '2027-01-16';
      const form = buildInitialForm({
        date: serverDate,
        title: 'Test Event',
        location: {},
      });

      // User edits but does not touch the date, then saves.
      // EventsApi calls toDateKey(form.date) to serialize back to the server.
      const resavedDate = toDateKey(form.date);

      expect(resavedDate).toBe(serverDate);
    });

    it('handles new events (no date provided): falls back to new Date()', () => {
      // A new event with no date should use new Date() (the `: new Date()` branch).
      // This test just ensures the branch isn't broken.
      const form = buildInitialForm({
        title: 'New Event',
        location: {},
        // no date field
      });

      expect(form.date instanceof Date).toBe(true);
      // Should be close to now (within a second for test stability)
      const now = new Date();
      expect(Math.abs(form.date.getTime() - now.getTime())).toBeLessThan(1000);
    });

    it('handles null date: falls back to new Date()', () => {
      const form = buildInitialForm({
        date: null,
        title: 'Event with null date',
        location: {},
      });

      expect(form.date instanceof Date).toBe(true);
    });
  });

  describe('buildInitialForm with no event (create mode)', () => {
    it('returns a new event dated ~7 days from now', () => {
      const form = buildInitialForm(null);

      expect(form.date instanceof Date).toBe(true);
      // Should be ~7 days from now, at 6 PM local time.
      const now = new Date();
      const expected = new Date();
      expected.setDate(expected.getDate() + 7);
      expected.setHours(18, 0, 0, 0);

      // Allow some time drift for test execution
      expect(Math.abs(form.date.getTime() - expected.getTime())).toBeLessThan(1000);
    });
  });
});
