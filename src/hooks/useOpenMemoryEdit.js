/**
 * useOpenMemoryEdit (067, FR-001/FR-007/FR-018) -- the pencil's handler, for every screen that
 * renders `JournalEntryCard` over the reader's own memories and does not already have one of
 * its own.
 *
 * `JournalScreen.openEdit` is the original of this and stays exactly as it is: it carries extra
 * screen-local state this hook does not need (`setShowEntryDetail`, `setUnfinishedEditOf`) and
 * is already covered by that screen's own tests. This hook is the subset every other caller
 * needs -- ownership, the unsaved-edit guard, the navigation -- kept in one place so a third
 * (or fourth) screen wiring up the pencil does not have to choose between duplicating the guard
 * and skipping it.
 *
 * Skipping the guard is not a shortcut worth taking: `CaptureScreen.startEditDraft` calls
 * `CaptureDraftStore.startEdit`, which **replaces** the one `EDIT` slot outright. Navigating
 * straight to Capture for memory B while memory A's edit sits unsaved in that slot would throw
 * A's edit away with no question asked -- the exact loss FR-013/US2-7 exists to stop, just
 * entered from a screen the fix never reached.
 */
import { useCallback } from 'react';
import { Alert } from 'react-native';
import CaptureDraftStore, { DraftSlot } from '../services/CaptureDraftStore';
import { isOwnMemory } from '../components/journal/JournalEntryCard';

/** `JournalScreen`'s own limit for naming an unsaved edit in the discard question (FR-013). */
const DRAFT_WORDS_LIMIT = 40;

/**
 * The first words of an unsaved edit, to name it in the question that would throw it away, or
 * **null** when it has none -- copied from `JournalScreen.draftFirstWords` rather than shared
 * across a module boundary neither screen otherwise needs.
 */
function draftFirstWords(draft) {
  const note = draft?.pieces?.find(
    (piece) => piece?.kind === 'text' && typeof piece.content === 'string' && piece.content.trim(),
  );
  if (!note) return null;
  const words = note.content.trim().replace(/\s+/g, ' ');
  return words.length > DRAFT_WORDS_LIMIT
    ? `${words.slice(0, DRAFT_WORDS_LIMIT).trimEnd()}…`
    : words;
}

/**
 * Returns a stable `(entry) => void` that opens the capture screen on an already-saved memory,
 * the same way `JournalScreen`'s pencil and detail-view Edit do: refuses a memory that is not
 * the reader's own, asks before discarding a *different* memory's unsaved edit, and otherwise
 * navigates straight in.
 *
 * `currentUserId` is read fresh on every call via the ref-free closure below -- callers already
 * re-create this per render when `currentUserId` changes, same as any other `useCallback`.
 */
export function useOpenMemoryEdit(navigation, currentUserId) {
  return useCallback(async (entry) => {
    const entryLocalId = entry?.localId;

    if (!entryLocalId) {
      Alert.alert(
        'Could not open that edit',
        'That memory could not be identified, so nothing has been opened and nothing has ' +
          'been changed.',
      );
      return;
    }

    // Checked here too, not only by whatever gated the pencil in the first place -- the same
    // defence-in-depth `JournalScreen.openEdit` applies, now that a second entry point exists.
    if (!isOwnMemory(entry, currentUserId)) {
      Alert.alert(
        'Could not open that edit',
        'This memory was written by somebody else, so it cannot be edited here. Nothing has ' +
          'been changed.',
      );
      return;
    }

    const open = () => navigation.navigate('Capture', { mode: 'edit', entryLocalId });

    let other = null;
    try {
      const draft = await CaptureDraftStore.load(DraftSlot.EDIT);
      // An unsaved edit of this very memory is not in the way: it *is* what opening this
      // reopens, and the capture screen reads it back for itself.
      other = draft && draft.entryLocalId !== entryLocalId ? draft : null;
    } catch (error) {
      console.warn('[useOpenMemoryEdit] could not tell whether another edit is unsaved', error);
      Alert.alert(
        'Could not open that edit',
        'The phone could not check whether you have another edit that has not been saved, ' +
          'so nothing has been opened and nothing has been changed. Please try again.',
      );
      return;
    }

    if (!other) {
      open();
      return;
    }

    const words = draftFirstWords(other);
    Alert.alert(
      words
        ? `Discard your unsaved edit of “${words}”?`
        : 'Discard your unsaved edit of your other memory?',
      'Only one unsaved edit is kept at a time, so opening this one removes the changes you ' +
        'have not saved. That memory itself stays exactly as it was.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            try {
              await CaptureDraftStore.discard(DraftSlot.EDIT);
            } catch (error) {
              console.warn('[useOpenMemoryEdit] the unsaved edit could not be discarded', error);
              Alert.alert(
                'Could not open that edit',
                'Your unsaved edit of the other memory is still here, and nothing has been ' +
                  'opened. Please try again.',
              );
              return;
            }
            open();
          },
        },
      ],
    );
  }, [navigation, currentUserId]);
}

export default useOpenMemoryEdit;
