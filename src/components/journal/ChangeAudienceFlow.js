/**
 * ChangeAudienceFlow (071 T006) -- change who can see a memory already saved.
 *
 * Props (contracts/phone.md `ChangeAudienceFlow({visible, entry, onClose})`, plus the results):
 * @param {boolean} visible
 * @param {object} entry The memory, as the repository maps it (`localId`, `serverId`, `visibility`,
 *   `sharedWith`, `pendingAudienceKind`, `narratorName`, `userId`).
 * @param {() => void} onClose Left without a change: dismissed, Cancel, or **Keep as it is**. Nothing saved.
 * @param {(result: {entry, peopleCount, countUnknown}) => void} [onDone] The server took the change
 *   (`JournalService.changeAudience`'s answer). The caller closes the flow and shows its feedback.
 * @param {(code: string, message: string) => void} [onError] Nothing was changed: `offline`,
 *   `check_failed` (who would see it could not be worked out), or `changeAudience`'s own code
 *   (`change_failed`, `sending`, ...). The flow goes back to the choices; the caller says so.
 *
 * What it does (FR-002 to FR-005, FR-007, FR-016, FR-020; research R2, R3):
 * - Opens the 058 `SaveAudienceSheet` with the memory's current word ticked. Nothing is ticked
 *   for Public, chosen people, or an audience it does not know (never Close family by default).
 * - A memory not yet sent (no server id): nobody else can see it yet, so a choice is saved at once.
 * - A sent memory (online): reads the server's copy once, when the flow opens (`JournalApi.getEntry`)
 *   -- never the phone's, which may be stale. The sheet waits on that read (the small busy line),
 *   then the narrator of a recorded story (`storyOf.id`) is locked in: ticked and not removable in
 *   Specific people, and merged into a group or people choice (FR-016, "including when narrowing").
 * - On a choice, the same read (one per opening) works out who sees it now: its stored list for chosen
 *   people, `wordPeople` of an older stored word, nobody for Only me. Then who the choice means
 *   (`wordPeople`, or the ids the sheet handed up for a group or ticked people). Nobody loses it -> saved at once, no extra
 *   question, also from Only me (FR-003, FR-007). Somebody does -> the sheet shows who, with
 *   **Keep as it is** and **Change it**; nothing changes until **Change it** (FR-004).
 * - The narrator of a recorded story (the same read's `storyOf.id`) is kept by the server on every
 *   audience (FR-016), so they are never named as losing it; neither is the owner. A read that fails
 *   locks nobody in (the phone keeps only the narrator's name, never their id) and the choice gets
 *   the general "Some people may no longer see this memory." line.
 * - Public, or a server copy that cannot be read or understood: always treated as narrowing, with
 *   their own line.
 * - The new people cannot be worked out, or there is no connection: nothing is saved, `onError`.
 * - A second tap (a choice while checking, a double tap on Change it) saves nothing more.
 * - Closing, by any route, saves nothing; an answer that arrives after it counts for nothing.
 *   While the change itself is being sent, closing is ignored, so its answer is always reported.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SaveAudienceSheet, {
  AUDIENCE_OPTIONS,
  useSignedInToken,
  peopleCount,
  useSheetStyles,
} from '../capture/SaveAudienceSheet';
import { wordPeople, connections } from '../../services/AudienceService';
import { JournalApi } from '../../api/JournalApi';
import JournalService from '../../services/JournalService';
import { NetworkMonitor } from '../../sync/NetworkMonitor';
import { makeStyles } from '../../theme/makeStyles';
import { useLook } from '../../theme/LookProvider';

/** The words the sheet offers, i.e. the ones a memory can be ticked with. */
const WORDS = AUDIENCE_OPTIONS.map((o) => o.value);

/** Wording: the names line is the spec's (FR-004); the others are the spec's edge cases, or draft. */
export const CHANGE_LINES = {
  title: 'Change who can see it?',
  chose: (label) => `You chose ${label}.`,
  public: 'Anyone can see this memory now.',
  unknown: 'Some people may no longer see this memory.',
  checking: 'Checking who can see it…',
  offline: 'No connection. Who can see this memory was not changed.',
  checkFailed: 'Who can see this memory could not be checked. Nothing was changed.',
  changeFailed: 'The change could not be saved. Who can see this memory was not changed.',
};

/** The word the sheet should open ticked with, or null (Public, chosen people, unknown). */
export function currentChoiceOf(entry) {
  if (entry?.pendingAudienceKind === 'immediate_family') return 'immediate_family';
  return WORDS.includes(entry?.visibility) ? entry.visibility : null;
}

/**
 * "Omar, Yusuf and 1 other will no longer see this memory." At most two names; everyone else
 * (more people, or people the owner cannot see) counted as others.
 */
export function losingLine(names, total) {
  const shown = names.slice(0, 2);
  const others = total - shown.length;
  const tail = ' will no longer see this memory.';
  if (shown.length === 0) return `${peopleCount(total)}${tail}`;
  if (others === 0) return `${shown.join(' and ')}${tail}`;
  return `${shown.join(', ')} and ${others} ${others === 1 ? 'other' : 'others'}${tail}`;
}

/** The words a server row may still hold from before 2026 (VisibilityLevels.Retiring), as the sheet says them. */
const STORED_WORDS = ['family', 'friends', 'family_friends'];

/**
 * Who sees the memory now, from the server's copy: `{kind:'people', ids}`, `{kind:'public'}` or
 * `{kind:'unknown'}`. A server row holds `private`, `custom` (Close family is stored as its people)
 * or `public`, or one of the older words. Never throws.
 */
async function oldAudience(server, token) {
  const visibility = server?.visibility;
  if (visibility === 'public') return { kind: 'public' };
  if (visibility === 'private') return { kind: 'people', ids: [] };
  if (visibility === 'custom') {
    const list = server?.sharedWith;
    return Array.isArray(list) && list.length > 0 && list.every((id) => typeof id === 'string' && id)
      ? { kind: 'people', ids: list }
      : { kind: 'unknown' };
  }
  if (STORED_WORDS.includes(visibility)) {
    try {
      return { kind: 'people', ids: await wordPeople(visibility, token) };
    } catch {
      return { kind: 'unknown' };
    }
  }
  return { kind: 'unknown' };
}

/** Who the choice means. Throws when that cannot be worked out. */
async function newPeople(choice, token) {
  if (typeof choice === 'string') return wordPeople(choice, token);
  if (choice?.audienceKind) return wordPeople(choice.audienceKind, token);
  if (Array.isArray(choice?.sharedWith)) return choice.sharedWith;
  throw new Error('Unknown audience choice');
}

/**
 * The narrator's user id from the server's copy, `null` for no narrator, `undefined` when the phone
 * knows there is one (`narratorName`) but the copy does not say who.
 */
function narratorIdOf(server, entry) {
  const id = server?.storyOf?.id;
  if (typeof id === 'string' && id) return id;
  return entry.narratorName ? undefined : null;
}

const NOBODY = [];

/** The narrator to lock in the sheet, from the server's copy: `[id]`, or none. */
function lockedOf(server) {
  const id = server?.storyOf?.id;
  return typeof id === 'string' && id ? [id] : NOBODY;
}

/**
 * The line to show before the change to a sent memory, or null when nobody loses it.
 * Throws `check_failed` when the new people cannot be worked out. `readServer` gives the server's
 * copy (the flow passes the read it made on opening); by default it reads it.
 */
export async function narrowingLine(entry, choice, token, readServer = () => JournalApi.getEntry(entry.serverId)) {
  let server;
  try {
    server = await readServer();
  } catch {
    return CHANGE_LINES.unknown;
  }
  const old = await oldAudience(server, token);
  if (old.kind === 'public') return CHANGE_LINES.public;
  if (old.kind === 'unknown') return CHANGE_LINES.unknown;
  if (old.ids.length === 0) return null;

  let next;
  try {
    next = new Set(await newPeople(choice, token));
  } catch (cause) {
    throw Object.assign(new Error(CHANGE_LINES.checkFailed), { code: 'check_failed', cause });
  }
  let losing = [...new Set(old.ids)].filter((id) => !next.has(id) && id !== entry.userId);
  if (losing.length === 0) return null;

  // The server always keeps the narrator (FR-016): never name them. Not knowing who they are
  // means not knowing who loses it.
  const narratorId = narratorIdOf(server, entry);
  if (narratorId === undefined) return CHANGE_LINES.unknown;
  losing = losing.filter((id) => id !== narratorId);
  if (losing.length === 0) return null;

  let known = [];
  try {
    known = await connections(token);
  } catch {
    known = []; // no names: everyone is counted, never left out
  }
  const nameOf = new Map(known.map((p) => [p.userId, p.name]));
  const names = losing.map((id) => nameOf.get(id)).filter(Boolean);
  return losingLine(names, losing.length);
}

/** What the person picked, as "You chose ..." says it. */
function choiceLabel(choice) {
  const value = typeof choice === 'string' ? choice : choice?.audienceKind;
  const option = AUDIENCE_OPTIONS.find((o) => o.value === value);
  if (option) return { label: option.label, icon: option.icon };
  return { label: peopleCount(choice?.sharedWith?.length ?? 0), icon: 'people-outline' };
}

const messageOf = (error) => {
  if (error?.code === 'offline') return CHANGE_LINES.offline;
  if (error?.code === 'check_failed') return CHANGE_LINES.checkFailed;
  return CHANGE_LINES.changeFailed;
};

export default function ChangeAudienceFlow({ visible, entry, onClose, onDone, onError }) {
  const styles = useStyles();
  const sheetStyles = useSheetStyles();
  const { palette } = useLook();
  const token = useSignedInToken();
  // `opening` (the server read), `choosing`, `checking`, `confirm` (with `choice` and `line`), or `saving`.
  const [step, setStep] = useState({ name: 'choosing' });
  // The narrator, locked in the sheet once the opening read names them (FR-016).
  const [lockedIds, setLockedIds] = useState(NOBODY);
  // The one server read of this opening, shared by the lock and the narrowing check.
  const readRef = useRef(null);
  // Synchronous twins: a second tap can land before React re-renders.
  const busyRef = useRef(false);
  // The change itself is on its way: closing waits for its answer, which is always reported.
  const savingRef = useRef(false);
  const generationRef = useRef(0);

  const reset = useCallback(() => {
    generationRef.current += 1;
    busyRef.current = false;
    savingRef.current = false;
    readRef.current = null;
    setLockedIds(NOBODY);
    setStep({ name: 'choosing' });
  }, []);

  const serverId = entry?.serverId;
  const readServer = useCallback(() => {
    if (!readRef.current) readRef.current = JournalApi.getEntry(serverId);
    return readRef.current;
  }, [serverId]);

  // Every way out the flow offers (Cancel, backdrop, back, Keep as it is). A check still running
  // counts for nothing from here, whether or not the caller hides the flow.
  const close = useCallback(() => {
    if (savingRef.current) return;
    reset();
    onClose?.();
  }, [reset, onClose]);

  useEffect(() => {
    if (!visible) reset();
  }, [visible, reset]);
  useEffect(() => () => { generationRef.current += 1; }, []);

  // On opening a sent memory: read the server's copy once, and lock its narrator in. Offline there
  // is nothing to read (a choice says so); a memory not yet sent has no narrator on the server.
  useEffect(() => {
    if (!visible || !serverId || NetworkMonitor.isOffline()) return;
    const generation = generationRef.current;
    const settle = (ids) => {
      if (generation !== generationRef.current) return;
      setLockedIds(ids);
      setStep((current) => (current.name === 'opening' ? { name: 'choosing' } : current));
    };
    setStep({ name: 'opening' });
    readServer().then((server) => settle(lockedOf(server)), () => settle(NOBODY));
  }, [visible, serverId, readServer]);

  const fail = useCallback(
    (error) => {
      busyRef.current = false;
      savingRef.current = false;
      setStep({ name: 'choosing' });
      onError?.(error?.code ?? 'change_failed', messageOf(error));
    },
    [onError],
  );

  const save = useCallback(
    async (choice, generation) => {
      savingRef.current = true;
      setStep({ name: 'saving' });
      try {
        const result = await JournalService.changeAudience(entry.localId, choice);
        if (generation !== generationRef.current) return;
        savingRef.current = false;
        onDone?.(result);
      } catch (error) {
        if (generation !== generationRef.current) return;
        fail(error);
      }
    },
    [entry, onDone, fail],
  );

  const choose = useCallback(
    async (choice) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const generation = generationRef.current;

      // Not sent yet: nobody else sees it, so there is nobody to lose it (research R3).
      if (!entry.serverId) {
        save(choice, generation);
        return;
      }
      if (NetworkMonitor.isOffline()) {
        fail({ code: 'offline' });
        return;
      }
      setStep({ name: 'checking' });
      let line;
      try {
        line = await narrowingLine(entry, choice, token, readServer);
      } catch (error) {
        if (generation === generationRef.current) fail(error);
        return;
      }
      if (generation !== generationRef.current) return;
      if (line === null) {
        save(choice, generation);
      } else {
        busyRef.current = false;
        setStep({ name: 'confirm', choice, line });
      }
    },
    [entry, token, save, fail, readServer],
  );

  const confirm = useCallback(() => {
    if (busyRef.current || step.name !== 'confirm') return;
    busyRef.current = true;
    save(step.choice, generationRef.current);
  }, [step, save]);

  if (!visible || !entry) return null;

  let body = null;
  if (step.name === 'opening' || step.name === 'checking' || step.name === 'saving') {
    body = (
      <View testID="change-audience-busy" style={styles.busy}>
        <ActivityIndicator size="small" color={palette.textMuted} />
        <Text style={styles.note}>{CHANGE_LINES.checking}</Text>
      </View>
    );
  }
  if (step.name === 'confirm') {
    const { label, icon } = choiceLabel(step.choice);
    body = (
      <View testID="change-audience-confirm">
        <Text style={styles.title}>{CHANGE_LINES.title}</Text>
        <Text style={styles.subtitle}>{CHANGE_LINES.chose(label)}</Text>
        <View style={[sheetStyles.option, sheetStyles.optionSelected]}>
          <Ionicons name={icon} size={20} color={palette.textLabel} />
          <Text style={styles.optionLabel}>{label}</Text>
          <Ionicons name="checkmark" size={20} color={palette.brand} />
        </View>
        <View style={styles.warning}>
          <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
          <Text testID="change-audience-line" style={styles.warningText} accessibilityLiveRegion="polite">
            {step.line}
          </Text>
        </View>
        <View style={styles.footer}>
          <TouchableOpacity
            testID="change-audience-keep"
            accessibilityRole="button"
            accessibilityLabel="Keep as it is"
            style={styles.keep}
            onPress={close}
          >
            <Text style={styles.keepLabel}>Keep as it is</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="change-audience-confirm-button"
            accessibilityRole="button"
            accessibilityLabel="Change it"
            style={styles.change}
            onPress={confirm}
          >
            <Text style={styles.changeLabel}>Change it</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <SaveAudienceSheet
      visible={visible}
      preSelected={currentChoiceOf(entry)}
      lockedIds={lockedIds}
      onChoose={choose}
      onDismiss={close}
      confirmation={body}
    />
  );
}

// The row comes from the sheet itself (`useSheetStyles`). The text styles repeat the sheet's
// values here because the theme's colour check (noDefaultColours) reads each Text's colour from
// this file's own styles.
const useStyles = makeStyles((p) => ({
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: p.textLabel,
  },
  subtitle: {
    marginTop: 4,
    marginBottom: 12,
    fontSize: 13,
    color: p.textMuted,
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginVertical: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    color: p.textLabel,
  },
  busy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  note: {
    fontSize: 13,
    color: p.textMuted,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  keep: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  keepLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textMuted,
  },
  change: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: p.brandFill,
  },
  changeLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export { ChangeAudienceFlow };
