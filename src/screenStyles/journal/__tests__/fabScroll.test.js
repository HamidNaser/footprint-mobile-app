// 103 T010: the + button's visibility follows the Journal list's scroll (FR-014).
import { getFabVisible, onFabVisible, resetFab, onJournalScroll } from '../fabScroll';

const scroll = (y, content = 5000, layout = 800) => onJournalScroll({
  nativeEvent: { contentOffset: { y }, contentSize: { height: content }, layoutMeasurement: { height: layout } },
});

beforeEach(() => { resetFab(); });

describe('fabScroll', () => {
  it('starts visible', () => {
    jest.isolateModules(() => {
      expect(require('../fabScroll').getFabVisible()).toBe(true);
    });
  });

  it('hides when scrolling down past the threshold', () => {
    scroll(10);
    expect(getFabVisible()).toBe(true);
    scroll(100);
    expect(getFabVisible()).toBe(false);
  });

  it('stays hidden when scrolling stops (same offset again)', () => {
    scroll(100);
    scroll(100);
    scroll(101);
    expect(getFabVisible()).toBe(false);
  });

  it('shows on a scroll up', () => {
    scroll(300);
    expect(getFabVisible()).toBe(false);
    scroll(280);
    expect(getFabVisible()).toBe(true);
  });

  it('shows at the end of the list', () => {
    scroll(300);
    expect(getFabVisible()).toBe(false);
    scroll(4180); // 4180 + 800 >= 5000 - 24
    expect(getFabVisible()).toBe(true);
  });

  it('shows near the top (y <= 24)', () => {
    scroll(300);
    scroll(24);
    expect(getFabVisible()).toBe(true);
  });

  it('ignores jitter of 4 or less in either direction', () => {
    scroll(300);
    scroll(296);
    expect(getFabVisible()).toBe(false);
    scroll(300);
    expect(getFabVisible()).toBe(false);
    scroll(100); // up: shows
    expect(getFabVisible()).toBe(true);
    scroll(104);
    expect(getFabVisible()).toBe(true);
  });

  it('a list shorter than the screen stays visible', () => {
    scroll(100, 500, 800);
    expect(getFabVisible()).toBe(true);
  });

  it('resetFab shows it again and clears the last offset', () => {
    scroll(300);
    resetFab();
    expect(getFabVisible()).toBe(true);
    scroll(310); // a fresh downward move past the threshold hides again
    expect(getFabVisible()).toBe(false);
  });

  it('resetFab(offset) keeps a retained offset, so the first scroll up from there shows it', () => {
    scroll(900);
    expect(getFabVisible()).toBe(false);
    resetFab(900); // returned to the list at the offset it kept
    expect(getFabVisible()).toBe(true);
    scroll(880); // scrolling up: stays shown
    expect(getFabVisible()).toBe(true);
    scroll(960); // scrolling down from there hides
    expect(getFabVisible()).toBe(false);
  });

  it('tells listeners only on a change, and unsubscribe stops it', () => {
    const cb = jest.fn();
    const off = onFabVisible(cb);
    scroll(300);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenLastCalledWith(false);
    scroll(400);
    expect(cb).toHaveBeenCalledTimes(1);
    scroll(380);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(cb).toHaveBeenLastCalledWith(true);
    off();
    scroll(600);
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('ignores an event without an offset', () => {
    expect(() => onJournalScroll({})).not.toThrow();
    expect(getFabVisible()).toBe(true);
  });
});
