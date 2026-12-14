import * as W from '../findPeopleWording';

describe('052 findPeopleWording: the approved words', () => {
  it('is word for word the approved page', () => {
    expect(W.FIND_PEOPLE_TITLE).toBe('Find the people in your photos?');
    expect(W.FIND_PEOPLE_INTRO).toBe(
      "FootPrint can notice the faces in your photos and put each person's pictures together. Name Grandma once, and you can see her photos in one place.",
    );
    expect(W.FIND_PEOPLE_BULLETS).toEqual([
      'It looks at faces. It learns which faces belong to the same person.',
      'The names are yours. Only you see the names you give.',
      'You are in control. You can turn it off, or erase everything it learned, at any time. Your photos stay.',
    ]);
    expect(W.FIND_PEOPLE_YES).toBe('Yes, find them');
    expect(W.FIND_PEOPLE_NOT_NOW).toBe('Not now');
    expect(W.FIND_PEOPLE_LINK).toBe('How it works and your privacy');
    expect(W.FIND_PEOPLE_FROM_NOW_ON).toBe(
      'It will look at photos you add from now on, not the ones already here.',
    );
    expect(W.COULD_NOT_TURN_ON_TEXT).toBe("We couldn't turn it on. Try again.");
    expect(W.COULD_NOT_CHECK_TEXT).toBe("We couldn't check just now. Try again.");
  });
});
