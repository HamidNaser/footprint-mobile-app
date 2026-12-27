import * as wording from '../newEventsWording';

const FORBIDDEN = [
  'celebration', 'party', 'wedding', 'funeral', 'special',
  'happy', 'sad', 'wonderful', 'memorable',
  'celebrat', 'birthday', 'anniversary', 'graduation', 'christmas', 'holiday',
  'reunion', 'joy', 'grief', 'tragic', 'beautiful', 'lovely', 'amazing',
  'unforgettable', 'precious',
  'sorry', 'unfortunately', 'excited', 'hope', 'love', 'enjoy', 'fun', 'great',
];

const stringsFrom = (v) => (typeof v === 'string' ? [v]
  : v && typeof v === 'object' ? Object.values(v).flatMap(stringsFrom) : []);

describe('New Events wording', () => {
  it('empty states: Classic words, except the my-events hint', () => {
    expect(wording.NEW_EVENTS_EMPTY).toEqual({
      my: { icon: 'calendar-outline', title: 'No events yet', hint: 'Tap the New event icon above to create your first event.' },
      invites: { icon: 'mail-outline', title: 'No invitations', hint: 'Invitations you receive will show up here.' },
      drafts: { icon: 'document-outline', title: 'No drafts', hint: 'Saved-but-unsent events live here.' },
    });
  });
  it('error words', () => {
    expect(wording.NEW_EVENTS_ERROR_TITLE).toBe("Couldn't load events");
    expect(wording.NEW_EVENTS_ERROR_FALLBACK).toBe('Something went wrong.');
    expect(wording.NEW_EVENTS_RETRY).toBe('Try again');
  });
  it('contains no forbidden word of meaning or feeling', () => {
    const texts = Object.values(wording).flatMap(stringsFrom);
    expect(texts.length).toBeGreaterThan(0);
    texts.forEach((t) => FORBIDDEN.forEach((w) => expect(t.toLowerCase()).not.toContain(w)));
  });
});
