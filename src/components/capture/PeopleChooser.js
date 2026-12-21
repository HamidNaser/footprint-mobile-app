/**
 * PeopleChooser (058 T010) -- "Specific people": the person's connections with a search and
 * ticks, inside the save sheet (FR-003, FR-004).
 *
 * Nobody is ticked when it opens and Save is unavailable until somebody is (US2 acceptance 1).
 * The search only hides rows: ticks are kept while it filters, and Save hands up everyone
 * ticked, shown or not (acceptance 4). Back hands up nothing -- leaving the list saves nothing
 * (FR-004). An empty list says there is nobody to pick yet.
 *
 * **It is presentational and does no reading of its own.** The caller (the sheet, T011) reads
 * the people with `AudienceService.connections` when Specific people is tapped and passes the
 * outcome in as `status` + `people`. Keeping the read in the sheet keeps all the sheet's
 * network and its offline rule (T012) in one place, and this list testable without a network.
 * A failed read is its own state, never shown as "nobody to pick" (sharing fails closed: "could
 * not tell" is not "there is nobody").
 *
 * It renders no `Modal` and no sheet chrome: the sheet swaps its own content for this one.
 *
 * 068 T033/T034 -- optional Favorites/Family/Friends chips (FR-005), additive and
 * backward-compatible: `people` entries may carry `kind: 'family'|'friend'` and
 * `favourite: boolean`, but neither is read unless the caller opts in with `showChips`. With
 * chips on, a person shows when (no chip is active, or they match at least one active chip) AND
 * (the search box is empty, or their name matches it) -- chips OR together, and AND with search,
 * matching the web's `ShareRecipientList.jsx` (068 T017). Ticks survive chips hiding a row,
 * exactly as they already survive search hiding one.
 *
 * 068 T036 fix round 1 (Important 1, spec.md FR-003) -- a fifth optional prop, `lines`, on the
 * same additive pattern: a partial override of `PEOPLE_LINES`'s *body* wording (the loading,
 * empty, failed and no-match states), merged over the defaults so a caller passing nothing, or
 * only some keys, is unaffected. The four props added below cover only the happy path, which left
 * this component's own 058-era sentences standing on the error paths of a flow they do not belong
 * to: "Nothing was **saved**" inside Share photos, where nothing is ever saved, only shared, and
 * "There is nobody to pick yet" where the question is who may *receive*. Same FR-003 defect as the
 * one the four props below fixed, surviving on the paths that round did not walk.
 *
 * 068 T035 fix round 1 (Critical 1/2, spec.md FR-003/FR-005) -- four more optional props, same
 * additive precedent as `showChips`: `title`, `searchPlaceholder`, `saveLabel` (each defaulting
 * to this component's own 058-era wording, so the existing "Specific people" caller,
 * `SaveAudienceSheet`, is unaffected) and `showChosenCount` (default `false`). The phone's
 * Share-photos screen (068, `SharePhotosScreen.js`) reuses this component for its step 2 but
 * must show the *web's* step 2 wording there (FR-003: "the same steps and wording") -- "Who
 * should get them?", "Search people", "Share N photos" (`shareMessages.js`), plus FR-005's "the
 * number chosen" (prototype `13-phone-share-who-gets-them.jpg`'s "2 chosen", `showChosenCount`,
 * rendered as `"{n} chosen"`, the same unconditional wording the web's own
 * `shareRecipientCountText` uses for every count including zero and one) -- none of which belong
 * to this component's own, unrelated "Specific people" product surface, so they are optional
 * rather than becoming this component's new defaults.
 *
 * Whole-branch review fix (Important 2) -- each row now also shows a Family/Friend label
 * underneath the name, matching the web's `ShareRecipientList.jsx` (its own `person.label`,
 * "Family"/"Friend", from `connectionsService.js`) and the prototype. This component has no
 * `label` field of its own -- `SharePhotosScreen.js` computes `kind: 'family'|'friend'` per
 * recipient, already read by the chip-matching logic above -- so the label is derived from that
 * same field: "Family" for `kind === 'family'`, "Friend" for `kind === 'friend'`. Shown only
 * when `showChips` is on AND `kind` is present, the same gate the chips themselves already use
 * ("neither [kind nor favourite] is read unless showChips is on"), so a caller passing plain
 * `{userId, name}` -- every caller before this fix, and `SaveAudienceSheet` still -- is
 * unaffected.
 *
 * Whole-branch review fix (Important 3) -- the Back control moves from the top of the list to
 * the footer, alongside Save, matching the web and the prototype's arrangement (Back lives in
 * the footer next to the forward/primary action, not above the title). Driven by a new optional
 * prop, `backPosition` (`'top'|'footer'`, default `'footer'`), rather than an unconditional move,
 * so a future caller that needs the old top placement can ask for it; today's two callers
 * (`SharePhotosScreen` and `SaveAudienceSheet`) both take the new default.
 *
 * 071 T012 (FR-016) -- an optional `lockedIds`: people the screen has locked in (Places Answer
 * mode; Interview "can always see it"). They show ticked from the first frame, tapping them does
 * nothing, and Save hands them up -- the listed ones in the list's order, then any locked id that
 * is not among the listed people (the screen's person need not be one of the connections read) --
 * so they can never be left out. With a locked person Save is available straight away. Without
 * `lockedIds` (every earlier caller) nothing changes.
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

/** Draft wording (058): only "nobody to pick yet" is the spec's. */
export const PEOPLE_LINES = {
  title: 'Specific people',
  loading: 'Getting your people…',
  none: 'There is nobody to pick yet. Friends and family you connect with will appear here.',
  failed: 'Your people could not be loaded. Nothing was saved.',
  noMatch: 'Nobody matches that search.',
};

// 068 T033/T034: the optional chip row. Order here is the order they render in.
const CHIPS = [
  { key: 'favorites', label: 'Favorites' },
  { key: 'family', label: 'Family' },
  { key: 'friends', label: 'Friends' },
];

const matchesChip = (person, key) => {
  if (key === 'favorites') return person.favourite === true;
  if (key === 'family') return person.kind === 'family';
  if (key === 'friends') return person.kind === 'friend';
  return false;
};

// Whole-branch review fix (Important 2): the row's own Family/Friend label, matching the web's
// `connectionsService.js` wording exactly ("Family"/"Friend", singular -- it describes one
// person's relationship, not a chip's plural group name).
const KIND_LABELS = { family: 'Family', friend: 'Friend' };

/**
 * @param {object} props
 * @param {'loading'|'ready'|'failed'} props.status  Where the caller's read of the people is.
 * @param {{userId: string, name: string, kind?: 'family'|'friend', favourite?: boolean}[]} [props.people]
 *   The connections, when `ready`; an empty list means nobody to pick yet. `kind`/`favourite`
 *   are only read when `showChips` is true.
 * @param {(userIds: string[]) => void} props.onSave  Save: the ticked ids, never empty, only
 *   ids still in `people`, in the list's order.
 * @param {() => void} props.onBack  Back to the sheet's choices; nothing is saved.
 * @param {boolean} [props.showChips]  Turns on the Favorites/Family/Friends chips above the
 *   search bar (default `false` -- chips never render without opting in, even when `people`
 *   carries `kind`/`favourite`).
 * @param {string} [props.title]  The heading above the list (default `PEOPLE_LINES.title`,
 *   "Specific people" -- a caller showing this inside a different product surface, such as
 *   068's Share-photos step 2, passes its own title instead).
 * @param {string} [props.searchPlaceholder]  The search box's placeholder (default `'Search'`).
 * @param {string} [props.saveLabel]  The primary button's label (default `'Save'`).
 * @param {boolean} [props.showChosenCount]  Shows `"{n} chosen"` (`testID="people-chosen-count"`)
 *   above the primary button, updating live with every tick (default `false` -- off for the
 *   existing "Specific people" caller, which has no such line).
 * @param {{loading?: string, none?: string, failed?: string, noMatch?: string}} [props.lines]
 *   A partial override of the body wording, merged over `PEOPLE_LINES`: any key left out keeps
 *   this component's own default, so an omitted prop (every caller but 068's Share-photos step 2)
 *   is unaffected. `title` is not read from here -- it has its own prop above.
 * @param {string[]} [props.lockedIds]  (071) Ticked, not removable, always handed up by `onSave`.
 * @param {'top'|'footer'} [props.backPosition]  Where the Back control renders (default
 *   `'footer'`, alongside Save -- matching the web and the prototype). `'top'`, above the title,
 *   is this component's own pre-fix placement, kept for a caller that needs it.
 */
export default function PeopleChooser({
  status, people = [], onSave, onBack, showChips = false,
  title = PEOPLE_LINES.title, searchPlaceholder = 'Search', saveLabel = 'Save', showChosenCount = false,
  lines, backPosition = 'footer', lockedIds,
}) {
  const styles = useStyles();
  const { palette } = useLook();
  // Any key the caller left out keeps this component's own default.
  const text = useMemo(() => ({ ...PEOPLE_LINES, ...(lines || {}) }), [lines]);
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState(() => new Set());
  const [activeChips, setActiveChips] = useState(() => new Set());

  const ready = status === 'ready';
  const locked = useMemo(() => new Set(lockedIds || []), [lockedIds]);
  // Only ids still in the list count -- a list that changed under the ticks never saves a stranger.
  // The one exception is a locked id: it is always handed up, listed or not (071 FR-016).
  const chosen = useMemo(() => {
    if (!ready) return [];
    const listed = people.filter((p) => ticked.has(p.userId) || locked.has(p.userId)).map((p) => p.userId);
    const unlisted = [...locked].filter((id) => !listed.includes(id));
    return [...listed, ...unlisted];
  }, [ready, people, ticked, locked]);
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return people.filter((p) => {
      const matchesSearch = !q || p.name.toLocaleLowerCase().includes(q);
      const matchesChips =
        !showChips || activeChips.size === 0 || [...activeChips].some((key) => matchesChip(p, key));
      return matchesSearch && matchesChips;
    });
  }, [people, query, showChips, activeChips]);

  const toggle = (userId) => {
    if (locked.has(userId)) return; // locked in by the screen: stays ticked
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  const toggleChip = (key) =>
    setActiveChips((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const canSave = chosen.length > 0;
  const save = () => {
    if (canSave) onSave?.(chosen);
  };

  const renderBody = () => {
    if (status === 'loading') {
      return (
        <View testID="people-loading" style={styles.noteRow}>
          <ActivityIndicator size="small" color={palette.textMuted} />
          <Text style={styles.note}>{text.loading}</Text>
        </View>
      );
    }
    if (!ready) {
      return (
        <Text testID="people-failed" style={styles.error} accessibilityLiveRegion="polite">
          {text.failed}
        </Text>
      );
    }
    if (people.length === 0) {
      return (
        <Text testID="people-none" style={styles.note}>
          {text.none}
        </Text>
      );
    }
    return (
      <>
        {showChips && (
          <View style={styles.chipRow}>
            {CHIPS.map(({ key, label }) => {
              const selected = activeChips.has(key);
              return (
                <TouchableOpacity
                  key={key}
                  testID={`people-chip-${key}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{ selected }}
                  style={[styles.chip, selected && styles.chipActive]}
                  onPress={() => toggleChip(key)}
                >
                  <Text style={[styles.chipLabel, selected && styles.chipLabelActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={palette.textMuted} />
          <TextInput
            testID="people-search"
            style={styles.searchInput}
            placeholder={searchPlaceholder}
            placeholderTextColor={palette.textMuted}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
            accessibilityLabel="Search your people"
          />
        </View>
        <ScrollView testID="people-list" style={styles.scroll} keyboardShouldPersistTaps="handled">
          {shown.length === 0 ? (
            <Text testID="people-no-match" style={styles.note}>
              {text.noMatch}
            </Text>
          ) : (
            shown.map(({ userId, name, kind }) => {
              const on = ticked.has(userId) || locked.has(userId);
              // Whole-branch review fix (Important 2): only read when the chips themselves are,
              // same gate -- a caller not opting into showChips never sees this either.
              const kindLabel = showChips && kind ? KIND_LABELS[kind] : null;
              return (
                <TouchableOpacity
                  key={userId}
                  testID={`people-row-${userId}`}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={locked.has(userId) ? { checked: on, disabled: true } : { checked: on }}
                  style={[styles.row, on && styles.rowTicked]}
                  onPress={() => toggle(userId)}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowLabel}>{name}</Text>
                    {kindLabel && (
                      <Text testID={`people-row-${userId}-label`} style={styles.rowSub}>
                        {kindLabel}
                      </Text>
                    )}
                  </View>
                  {on && <Ionicons name="checkmark" size={20} color={palette.brand} />}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </>
    );
  };

  const backControl = (
    <TouchableOpacity
      testID="people-back"
      accessibilityRole="button"
      accessibilityLabel="Back, without saving"
      style={backPosition === 'footer' ? styles.backFooter : styles.back}
      onPress={() => onBack?.()}
    >
      <Ionicons name="chevron-back" size={18} color={palette.textMuted} />
      <Text style={styles.backLabel}>Back</Text>
    </TouchableOpacity>
  );

  return (
    <View testID="people-chooser" style={styles.container}>
      {backPosition === 'top' && backControl}

      <Text style={styles.title}>{title}</Text>

      {renderBody()}

      {showChosenCount && ready && (
        <Text testID="people-chosen-count" style={styles.note}>{`${chosen.length} chosen`}</Text>
      )}

      <View style={styles.footer}>
        {backPosition === 'footer' && backControl}
        <TouchableOpacity
          testID="people-save"
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          accessibilityState={{ disabled: !canSave }}
          disabled={!canSave}
          style={[styles.save, !canSave && styles.saveDisabled]}
          onPress={save}
        >
          <Text style={styles.saveLabel}>{saveLabel}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// The sheet's own look (SaveAudienceSheet): rows, ticks, colours and type sizes.
// 059 T022: the colours are SaveAudienceSheet's roles (this sits on its `surface` panel).
const useStyles = makeStyles((p) => ({
  container: {
    flexShrink: 1,
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  // Whole-branch review fix (Important 3): the footer placement, alongside Save.
  backFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  backLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textMuted,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: p.textLabel,
    marginTop: 4,
    marginBottom: 12,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.fillGroupedOnPanel,
  },
  chipActive: {
    borderColor: p.brand,
    backgroundColor: p.selectedTint,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textMuted,
  },
  chipLabelActive: {
    color: p.brand,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.fillGroupedOnPanel,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: p.textLabel,
    padding: 0,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.card,
  },
  rowTicked: {
    borderColor: p.brand,
    backgroundColor: p.selectedTint,
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  // Whole-branch review fix (Important 2): the Family/Friend label under the name.
  rowSub: {
    fontSize: 13,
    color: p.textMuted,
    marginTop: 2,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  note: {
    fontSize: 13,
    color: p.textMuted,
    marginBottom: 8,
  },
  error: {
    fontSize: 13,
    color: p.danger,
    marginBottom: 8,
  },
  // Whole-branch review fix (Important 3): Back and Save sit side by side in the footer.
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  save: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: p.brandFill,
  },
  saveDisabled: {
    opacity: 0.4,
  },
  saveLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export { PeopleChooser };
