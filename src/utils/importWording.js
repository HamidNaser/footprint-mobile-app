// 080 FR-034 / FR-012: the binding wording of the choose-photos import. The website keeps the same strings in
// src/pages/Import/importWording.js; two tests keep the two in step. Counts carry thousands separators.

export const BIG_IMPORT_THRESHOLD = 1000;
export const FINISH_IMPORT_LABEL = 'Finish your import';

const n = (count) => count.toLocaleString('en-US');
const photographs = (count) => `${n(count)} ${count === 1 ? 'photograph' : 'photographs'}`;

export const isBigImport = (count) => count >= BIG_IMPORT_THRESHOLD;

export const importButtonLabel = (count) => `Import ${photographs(count)}`;

export const bigImportLine = (count) =>
  `That is a big import: ${photographs(count)}. It may take a long time. ` +
  'Keep FootPrint open and your phone charged. You can stop any time or continue later.';

export function stoppedMessage({ imported, total, entries }) {
  const wasWere = imported === 1 ? 'was' : 'were';
  const entryWord = entries === 1 ? 'entry' : 'entries';
  const notImported = total - imported;
  return (
    `Stopped. ${n(imported)} of ${photographs(total)} ${wasWere} imported and grouped into ${n(entries)} ${entryWord}. ` +
    `${n(notImported)} ${notImported === 1 ? 'was' : 'were'} not imported.`
  );
}

export const continueLabel = (left) => `Continue your import — ${n(left)} left`;

// FR-007, phone only (the website names set-aside files its own way): the Library page and
// Review say how many videos will not be imported, and nothing when there are none.
export const videosNotImportedLine = (count) =>
  (count > 0 ? `${n(count)} ${count === 1 ? 'video' : 'videos'} will not be imported.` : null);
