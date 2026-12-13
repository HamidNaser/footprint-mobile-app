/**
 * Whether a typed or spoken piece is marked "Added later" (046 FR-013).
 *
 * The Hub computes the mark and sends `addedLater` on every block it has seen, so that answer
 * wins. A piece the phone wrote but has not yet synced carries no server answer; it is judged by
 * the same rule the Hub uses (`isWrittenLater`, `writtenOn.js`): written more than 2 calendar
 * days after the memory's last possible day. Unknown is never "later".
 */
import { isWrittenLater } from './writtenOn';

/**
 * @param {{addedLater?: boolean, writtenOn?: string|null}|null} piece
 * @param {{date?: string|null, datePrecision?: string}|null} memory
 */
export function pieceIsAddedLater(piece, memory) {
  if (!piece) return false;
  if (typeof piece.addedLater === 'boolean') return piece.addedLater;
  return isWrittenLater(piece.writtenOn, memory?.date, memory?.datePrecision || 'day');
}

/** True when any text or voice block of the memory is marked. */
export function anyPieceAddedLater(memory) {
  return (memory?.contentBlocks || []).some(
    (block) => (block.type === 'text' || block.type === 'audio') && pieceIsAddedLater(block, memory)
  );
}
