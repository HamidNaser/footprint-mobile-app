/**
 * GroupEditScreen (071 T010, FR-010, FR-011, FR-014, FR-018; screens 08 and 09) -- one full screen
 * to make a new group or edit one: the name, family and friends to tick, the line that someone
 * added sees only what is shared from then on, and Cancel and Save at the bottom.
 *
 * Route params: `{ group }` to edit (`{ id, name, memberIds, memberCount }` from `listGroups`), or
 * `{}` for a new group. (075) The group also carries `picture` and `members: [{ id, avatarUrl }]`; the
 * picture chooser hands its choice back as `chosenPicture` ('' = initials), held here and sent by Save in the
 * same call as the name (one create, or one PATCH): saved together or neither.
 *
 * The rules are the website's (research R4): a name is required (up to 60 characters, the server's
 * limit; a refused name shows the server's own message) and a group may have nobody in it. Save
 * sends only what changed, one call at a time and in order: a new group is one create; an edit is
 * a rename (if the name changed), then one add with everyone newly ticked, then one remove per
 * person unticked. A failure stops there. A first call the server answered and refused shows the
 * server's message for a 4xx (a refused name), the plain failed line otherwise. A call with no
 * answer (lost connection) may still have landed, so "nothing was saved" is said only when the
 * phone was offline before sending: an edit is then read back like a partial save; a create
 * re-reads the list and, if a group by that name is there (or the list cannot be read), says it
 * may have been saved and keeps Save unavailable, so a retry never makes a second group. If some
 * calls had already gone through, the group is read back from the server and shown as it is now
 * saved, with a line saying some changes were not saved -- never a guess at which half landed.
 * Cancel or back saves nothing; while a save runs, Cancel, back, the swipe and the hardware Back
 * are held.
 *
 * Changing a group never changes who sees memories already shared with it (FR-014): a memory keeps
 * the people chosen at the time, so nothing here touches memories.
 *
 * The people are `AudienceService.connections` (names, each person once), split into Family and
 * Friends by `HomeService.getConnections` as the Share photos screen does (family wins when someone
 * is both). Both reads must succeed; a failure is its own state with Try again, never shown as
 * "nobody to pick" (fails closed), and Save is unavailable until the people are read. A member who
 * is no longer among the person's connections is not listed and is never removed by saving.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import {
  connections,
  listGroups,
  createGroup,
  renameGroup,
  addGroupMembers,
  removeGroupMember,
} from '../services/AudienceService';
import GroupPicture from '../components/groups/GroupPicture';
import Avatar from '../components/Avatar';
import { getConnections } from '../services/HomeService';
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { useBusyWhile } from '../services/busyRegistry';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

/** The server's limit on a group name (the website's rule). */
export const GROUP_NAME_MAX = 60;

/** Draft wording; only the from-then-on line is the spec's (FR-011). */
export const GROUP_EDIT_LINES = {
  newTitle: 'New group',
  editTitle: 'Edit group',
  nameLabel: 'Group name',
  namePlaceholder: 'Name your group',
  family: 'Family',
  friends: 'Friends',
  fromThenOn:
    'Someone you add will see what is shared with this group from then on, not what was shared before they joined.',
  loading: 'Getting your people…',
  loadFailed: 'Your family and friends could not be loaded.',
  retry: 'Try again',
  nobody: 'There is nobody to add yet. Friends and family you connect with will appear here.',
  changePicture: 'Change picture',
  pictureOffline: 'Changing the picture needs a connection. Nothing was changed.',
  cancel: 'Cancel',
  save: 'Save',
  offline: 'Saving a group needs a connection. Nothing was saved.',
  failed: 'The group could not be saved.',
  partial: 'Some changes were not saved. This is the group as it is saved now.',
  partialUnknown:
    'Some changes were not saved, and the group could not be read back. Go back and open it again.',
  maybePartial: 'Some changes may not have been saved. This is the group as it is saved now.',
  notSent: 'The group could not be saved. Check your connection and try again.',
  maybeCreated:
    'The group may have been saved. Go back and check your groups before trying again.',
};

/** True when the server answered and refused (a 4xx): its own message is meant for the person. */
const isRefusal = (err) => Number.isInteger(err?.status) && err.status >= 400 && err.status < 500;

/** The navigation actions that leave the screen backwards, held while a save runs. */
const BACK_ACTIONS = ['GO_BACK', 'POP', 'POP_TO_TOP'];

const readOffline = () =>
  typeof NetworkMonitor?.isOffline === 'function' ? NetworkMonitor.isOffline() : false;

export default function GroupEditScreen({ navigation, route }) {
  const styles = useStyles();
  const { palette } = useLook();
  const { accessToken } = useAuth() || {};
  const initial = route?.params?.group || null;
  const isEdit = !!initial;

  // What the server has saved: the starting point every Save compares against.
  const [saved, setSaved] = useState(() =>
    initial
      ? { id: initial.id, name: initial.name, memberIds: [...initial.memberIds], picture: initial.picture || '' }
      : null);
  // (075) The picture the person has chosen ('' = initials). It is only sent with Save, in the one call
  // that also carries the name, and shown as chosen until the server answers: on a failure it goes back.
  const [picture, setPicture] = useState(initial?.picture || '');
  // Photos of the members the server named (a listed person who is not a member has none: initials).
  const avatarById = useMemo(
    () => new Map((initial?.members || []).map((m) => [m.id, m.avatarUrl])),
    [initial],
  );
  const chosen = route?.params?.chosenPicture;
  useEffect(() => {
    if (typeof chosen !== 'string') return;
    setPicture(chosen);
    // Used once: cleared so the same choice made again later (after a failed save) is seen as new.
    navigation?.setParams?.({ chosenPicture: undefined });
  }, [chosen, navigation]);
  const [name, setName] = useState(initial?.name || '');
  const [ticked, setTicked] = useState(() => new Set(initial?.memberIds || []));

  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'failed'
  const [family, setFamily] = useState([]);
  const [friends, setFriends] = useState([]);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [unknown, setUnknown] = useState(false); // a partial save that could not be read back
  const savingRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const dirty = isEdit
    ? name.trim() !== saved?.name || !sameMembers(saved?.memberIds || [], ticked) || picture !== saved?.picture
    : !!name.trim() || ticked.size > 0 || !!picture;
  useBusyWhile(dirty, 'typing');
  // While a save runs, leaving would hide how it ended: the hardware Back is held and the iOS
  // swipe (native, which `beforeRemove` cannot stop) is turned off, as FacePersonScreen does.
  useBusyWhile(saving, 'saving');
  const swipeTouched = useRef(false);
  useEffect(() => {
    if (!saving && !swipeTouched.current) return;
    swipeTouched.current = true;
    navigation?.setOptions?.({ gestureEnabled: !saving });
  }, [saving, navigation]);
  useEffect(() => {
    if (typeof navigation?.addListener !== 'function') return undefined;
    return navigation.addListener('beforeRemove', (e) => {
      if (savingRef.current && BACK_ACTIONS.includes(e?.data?.action?.type)) e.preventDefault();
    });
  }, [navigation]);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const [people, connected] = await Promise.all([
        connections(accessToken),
        getConnections(accessToken),
      ]);
      if (!mounted.current) return;
      const familyIds = new Set(connected?.family || []);
      setFamily(people.filter((p) => familyIds.has(p.userId)));
      setFriends(people.filter((p) => !familyIds.has(p.userId)));
      setStatus('ready');
    } catch {
      if (mounted.current) setStatus('failed');
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  // Ticks in the list's order: Family, then Friends.
  const listed = useMemo(() => [...family, ...friends], [family, friends]);

  const toggle = (userId) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });

  const trimmed = name.trim();
  const canSave = status === 'ready' && !!trimmed && !saving && !unknown;

  /** The calls this Save needs, in order, each a function of no arguments. */
  const plan = () => {
    if (!saved) {
      const ids = listed.filter((p) => ticked.has(p.userId)).map((p) => p.userId);
      return [() => (picture
        ? createGroup(trimmed, ids, accessToken, picture)
        : createGroup(trimmed, ids, accessToken))];
    }
    const steps = [];
    // One PATCH carries the name and the picture together; the picture rides only when it changed.
    if (trimmed !== saved.name || picture !== saved.picture) {
      steps.push(() => (picture !== saved.picture
        ? renameGroup(saved.id, trimmed, accessToken, picture)
        : renameGroup(saved.id, trimmed, accessToken)));
    }
    const before = new Set(saved.memberIds);
    const adds = listed.filter((p) => ticked.has(p.userId) && !before.has(p.userId)).map((p) => p.userId);
    if (adds.length) steps.push(() => addGroupMembers(saved.id, adds, accessToken));
    // Only people listed here can be unticked; a member not listed is never removed.
    const removes = listed.filter((p) => before.has(p.userId) && !ticked.has(p.userId)).map((p) => p.userId);
    for (const userId of removes) steps.push(() => removeGroupMember(saved.id, userId, accessToken));
    return steps;
  };

  const reload = async (groupId, line) => {
    try {
      const groups = await listGroups(accessToken);
      const found = groups.find((g) => g.id === groupId);
      if (!found) throw new Error('group not found');
      if (!mounted.current) return;
      setSaved({ id: found.id, name: found.name, memberIds: [...found.memberIds], picture: found.picture || '' });
      setName(found.name);
      setPicture(found.picture || '');
      setTicked(new Set(found.memberIds));
      setMessage(line);
    } catch {
      if (!mounted.current) return;
      setUnknown(true);
      setMessage(GROUP_EDIT_LINES.partialUnknown);
    }
  };

  /**
   * A create that got no answer (lost connection, unreadable reply) may still have been saved.
   * The list is read again: no group by that name means it was not; one by that name, or a list
   * that cannot be read, means it may have been, and Save stays unavailable so a retry never
   * makes a second group. (A group already called that before also counts: the safe side.)
   */
  const recheckCreated = async (groupName) => {
    try {
      const groups = await listGroups(accessToken);
      if (!mounted.current) return;
      if (groups.some((g) => g.name === groupName)) {
        setUnknown(true);
        setMessage(GROUP_EDIT_LINES.maybeCreated);
      } else {
        setMessage(GROUP_EDIT_LINES.notSent);
      }
    } catch {
      if (!mounted.current) return;
      setUnknown(true);
      setMessage(GROUP_EDIT_LINES.maybeCreated);
    }
  };

  const save = async () => {
    if (savingRef.current || !canSave) return;
    setMessage('');
    if (readOffline()) {
      setMessage(GROUP_EDIT_LINES.offline);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const steps = plan();
    let done = 0;
    try {
      for (const step of steps) {
        await step();
        done += 1;
      }
      // Released before leaving, so the hold on going back does not stop this screen's own close.
      savingRef.current = false;
      if (mounted.current) navigation.goBack();
    } catch (err) {
      if (!mounted.current) return;
      // The old picture stays on screen until the server has answered yes (FR-014); a partial
      // save is read back below and shows what the server now has.
      // (A failed create has no old picture: the person's choice stays for the retry.)
      if (done === 0 && saved) setPicture(saved.picture || '');
      const answered = Number.isInteger(err?.status);
      if (done === 0 && answered) {
        // Refused or failed with an answer: nothing was saved.
        setMessage(isRefusal(err) && err.message ? err.message : GROUP_EDIT_LINES.failed);
      } else if (!saved) {
        // No answer to the create: it may have landed. Never claim it did not.
        await recheckCreated(trimmed);
      } else {
        await reload(saved.id, done === 0 || !answered ? GROUP_EDIT_LINES.maybePartial : GROUP_EDIT_LINES.partial);
      }
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const changePicture = () => {
    setMessage('');
    if (readOffline()) {
      setMessage(GROUP_EDIT_LINES.pictureOffline);
      return;
    }
    navigation.navigate('GroupPicture', { name: trimmed || name, picture });
  };

  const close = () => {
    if (!savingRef.current) navigation.goBack();
  };

  const renderSection = (key, title, people) =>
    people.length > 0 && (
      <View testID={`group-section-${key}`}>
        <Text style={styles.sectionLabel}>{title}</Text>
        {people.map(({ userId, name: personName }) => {
          const on = ticked.has(userId);
          return (
            <TouchableOpacity
              key={userId}
              testID={`group-person-${userId}`}
              accessibilityRole="checkbox"
              accessibilityLabel={personName}
              accessibilityState={{ checked: on }}
              style={[styles.row, on && styles.rowTicked]}
              onPress={() => toggle(userId)}
              disabled={saving}
            >
              <Avatar src={avatarById.get(userId) || null} name={personName} size={32} style={styles.face} />
              <Text style={styles.rowLabel}>{personName}</Text>
              {on && <Ionicons name="checkmark" size={20} color={palette.brand} />}
            </TouchableOpacity>
          );
        })}
      </View>
    );

  const renderPeople = () => {
    if (status === 'loading') {
      return (
        <View testID="group-people-loading" style={styles.noteRow}>
          <ActivityIndicator size="small" color={palette.textMuted} />
          <Text style={styles.note}>{GROUP_EDIT_LINES.loading}</Text>
        </View>
      );
    }
    if (status === 'failed') {
      return (
        <View style={styles.noteRow}>
          <Text style={styles.error} accessibilityLiveRegion="polite">{GROUP_EDIT_LINES.loadFailed}</Text>
          <TouchableOpacity testID="group-retry" accessibilityRole="button" onPress={load}>
            <Text style={styles.link}>{GROUP_EDIT_LINES.retry}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (listed.length === 0) return <Text style={styles.note}>{GROUP_EDIT_LINES.nobody}</Text>;
    return (
      <>
        {renderSection('family', GROUP_EDIT_LINES.family, family)}
        {renderSection('friends', GROUP_EDIT_LINES.friends, friends)}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container} testID="group-edit-screen">
      <View style={styles.header}>
        <TouchableOpacity
          testID="group-back"
          accessibilityRole="button"
          accessibilityLabel="Back, without saving"
          onPress={close}
          disabled={saving}
          style={styles.headerSide}
        >
          <Ionicons name="arrow-back" size={24} color={palette.textStrong} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEdit ? GROUP_EDIT_LINES.editTitle : GROUP_EDIT_LINES.newTitle}
        </Text>
        <View style={styles.headerSide} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          testID="group-edit-scroll"
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.pictureBlock} testID="group-edit-picture">
            <GroupPicture picture={picture} name={trimmed || name} size={88} />
            <TouchableOpacity
              testID="group-change-picture"
              accessibilityRole="button"
              accessibilityLabel={GROUP_EDIT_LINES.changePicture}
              onPress={changePicture}
              disabled={saving}
            >
              <Text style={styles.link}>{GROUP_EDIT_LINES.changePicture}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>{GROUP_EDIT_LINES.nameLabel}</Text>
          <TextInput
            testID="group-name"
            style={styles.input}
            value={name}
            onChangeText={setName}
            maxLength={GROUP_NAME_MAX}
            placeholder={GROUP_EDIT_LINES.namePlaceholder}
            placeholderTextColor={palette.textMuted}
            accessibilityLabel={GROUP_EDIT_LINES.nameLabel}
            editable={!saving}
            returnKeyType="done"
          />

          {renderPeople()}

          <Text style={styles.note}>{GROUP_EDIT_LINES.fromThenOn}</Text>

          {!!message && (
            <Text testID="group-message" style={styles.error} accessibilityLiveRegion="polite">
              {message}
            </Text>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            testID="group-cancel"
            accessibilityRole="button"
            accessibilityLabel={GROUP_EDIT_LINES.cancel}
            style={[styles.button, styles.cancel]}
            onPress={close}
            disabled={saving}
          >
            <Text style={styles.cancelLabel}>{GROUP_EDIT_LINES.cancel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            testID="group-save"
            accessibilityRole="button"
            accessibilityLabel={GROUP_EDIT_LINES.save}
            accessibilityState={{ disabled: !canSave, busy: saving }}
            disabled={!canSave}
            style={[styles.button, styles.save, !canSave && styles.saveDisabled]}
            onPress={save}
          >
            {saving
              ? <ActivityIndicator color={palette.onPrimary} />
              : <Text style={styles.saveLabel}>{GROUP_EDIT_LINES.save}</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function sameMembers(ids, set) {
  return ids.length === set.size && ids.every((id) => set.has(id));
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line,
  },
  headerSide: { width: 40 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: p.textStrong },
  content: { padding: 16, paddingBottom: 24 },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: p.textMuted, textTransform: 'uppercase', marginTop: 8, marginBottom: 8 },
  input: {
    backgroundColor: p.card, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.lineInputIos, padding: 14, fontSize: 17, color: p.textStrong, marginBottom: 12,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 14, marginBottom: 8, borderRadius: 12,
    borderWidth: 1, borderColor: p.line, backgroundColor: p.card,
  },
  rowTicked: { borderColor: p.brand, backgroundColor: p.selectedTint },
  pictureBlock: { alignItems: 'center', gap: 8, marginBottom: 8 },
  face: { marginRight: 12 },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '600', color: p.textStrong },
  noteRow: { alignItems: 'flex-start', gap: 8, marginVertical: 8 },
  note: { fontSize: 13, color: p.textMuted, lineHeight: 18, marginTop: 8 },
  error: { fontSize: 14, color: p.danger, marginTop: 12 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, backgroundColor: p.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.line,
  },
  button: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  cancel: { borderWidth: 1, borderColor: p.line, backgroundColor: p.card },
  cancelLabel: { fontSize: 16, fontWeight: '600', color: p.textMuted },
  save: { backgroundColor: p.primary },
  saveDisabled: { opacity: 0.4 },
  saveLabel: { fontSize: 16, fontWeight: '700', color: p.onPrimary },
}));
