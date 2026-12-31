import {
  BIG_IMPORT_THRESHOLD,
  FINISH_IMPORT_LABEL,
  isBigImport,
  importButtonLabel,
  bigImportLine,
  stoppedMessage,
  continueLabel,
  videosNotImportedLine,
} from '../importWording';

// 080 FR-034 / FR-012: the binding wording. The website keeps the same strings in
// src/pages/Import/importWording.js; two tests keep the two in step.
describe('import wording (080 FR-034)', () => {
  it('the big-import threshold is 1,000', () => {
    expect(BIG_IMPORT_THRESHOLD).toBe(1000);
    expect(isBigImport(999)).toBe(false);
    expect(isBigImport(1000)).toBe(true);
    expect(isBigImport(3627)).toBe(true);
  });

  it('the Import button states the number, singular and plural, with separators', () => {
    expect(importButtonLabel(1)).toBe('Import 1 photograph');
    expect(importButtonLabel(312)).toBe('Import 312 photographs');
    expect(importButtonLabel(3627)).toBe('Import 3,627 photographs');
  });

  it('the Stopped message begins "Stopped." and states N of M imported, grouped, and how many were not', () => {
    const msg = stoppedMessage({ imported: 240, total: 312, entries: 6 });
    expect(msg.startsWith('Stopped.')).toBe(true);
    expect(msg).toBe('Stopped. 240 of 312 photographs were imported and grouped into 6 entries. 72 were not imported.');
    expect(stoppedMessage({ imported: 1, total: 3627, entries: 1 })).toBe(
      'Stopped. 1 of 3,627 photographs was imported and grouped into 1 entry. 3,626 were not imported.',
    );
  });

  it('the continue offer reads "Continue your import — N left"', () => {
    expect(continueLabel(72)).toBe('Continue your import — 72 left');
    expect(continueLabel(1924)).toBe('Continue your import — 1,924 left');
  });

  it('the finishing offer reads "Finish your import"', () => {
    expect(FINISH_IMPORT_LABEL).toBe('Finish your import');
  });

  it('the big-import line has its four parts', () => {
    const line = bigImportLine(3627);
    expect(line).toContain('big import');
    expect(line).toContain('3,627 photographs');
    expect(line).toContain('may take a long time');
    expect(line).toContain('Keep FootPrint open and your phone charged');
    expect(line).toContain('stop any time or continue later');
  });

  // FR-007, phone only: the Library page and Review (T037) both read this.
  it('the videos line: "N videos will not be imported", singular for 1, nothing for 0', () => {
    expect(videosNotImportedLine(1924)).toBe('1,924 videos will not be imported.');
    expect(videosNotImportedLine(1)).toBe('1 video will not be imported.');
    expect(videosNotImportedLine(0)).toBeNull();
  });
});
