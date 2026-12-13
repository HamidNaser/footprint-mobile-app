/** 046 T022: the Hub's writtenOn and addedLater survive adaptEntry's block adapter. */
import { adaptEntry } from '../SocialService';

const entryWith = (contentBlocks) => ({ id: 'e1', userId: 'u1', date: '2020-03-10', contentBlocks });

it('keeps writtenOn and addedLater on text and audio blocks', () => {
  const out = adaptEntry(entryWith([
    { id: 'b1', type: 'text', content: 'old', writtenOn: '2020-03-10', addedLater: false },
    { id: 'b2', type: 'text', content: 'new', writtenOn: '2021-01-05', addedLater: true },
    { id: 'b3', type: 'audio', media: [], writtenOn: '2021-01-06', addedLater: true },
  ])).contentBlocks;
  expect(out.map((b) => b.addedLater)).toEqual([false, true, true]);
  expect(out.map((b) => b.writtenOn)).toEqual(['2020-03-10', '2021-01-05', '2021-01-06']);
});

it('leaves them absent when the Hub sends none (older Hub)', () => {
  const [block] = adaptEntry(entryWith([{ id: 'b1', type: 'text', content: 'x' }])).contentBlocks;
  expect('addedLater' in block).toBe(false);
  expect('writtenOn' in block).toBe(false);
});
