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
 */
export default function PeopleChooser({ status, people = [], onSave, onBack, showChips = false }) {
  const styles = useStyles();
  const { palette } = useLook();
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState(() => new Set());
  const [activeChips, setActiveChips] = useState(() => new Set());

  const ready = status === 'ready';
  // Only ids still in the list count -- a list that changed under the ticks never saves a stranger.
  const chosen = useMemo(
    () => (ready ? people.filter((p) => ticked.has(p.userId)).map((p) => p.userId) : []),
    [ready, people, ticked],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return people.filter((p) => {
      const matchesSearch = !q || p.name.toLocaleLowerCase().includes(q);
      const matchesChips =
        !showChips || activeChips.size === 0 || [...activeChips].some((key) => matchesChip(p, key));
      return matchesSearch && matchesChips;
    });
  }, [people, query, showChips, activeChips]);

  const toggle = (userId) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });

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
          <Text style={styles.note}>{PEOPLE_LINES.loading}</Text>
        </View>
      );
    }
    if (!ready) {
      return (
        <Text testID="people-failed" style={styles.error} accessibilityLiveRegion="polite">
          {PEOPLE_LINES.failed}
        </Text>
      );
    }
    if (people.length === 0) {
      return (
        <Text testID="people-none" style={styles.note}>
          {PEOPLE_LINES.none}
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
            placeholder="Search"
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
              {PEOPLE_LINES.noMatch}
            </Text>
          ) : (
            shown.map(({ userId, name }) => {
              const on = ticked.has(userId);
              return (
                <TouchableOpacity
                  key={userId}
                  testID={`people-row-${userId}`}
                  accessibilityRole="checkbox"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: on }}
                  style={[styles.row, on && styles.rowTicked]}
                  onPress={() => toggle(userId)}
                >
                  <Text style={styles.rowLabel}>{name}</Text>
                  {on && <Ionicons name="checkmark" size={20} color={palette.brand} />}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </>
    );
  };

  return (
    <View testID="people-chooser" style={styles.container}>
      <TouchableOpacity
        testID="people-back"
        accessibilityRole="button"
        accessibilityLabel="Back, without saving"
        style={styles.back}
        onPress={() => onBack?.()}
      >
        <Ionicons name="chevron-back" size={18} color={palette.textMuted} />
        <Text style={styles.backLabel}>Back</Text>
      </TouchableOpacity>

      <Text style={styles.title}>{PEOPLE_LINES.title}</Text>

      {renderBody()}

      <TouchableOpacity
        testID="people-save"
        accessibilityRole="button"
        accessibilityLabel="Save"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        style={[styles.save, !canSave && styles.saveDisabled]}
        onPress={save}
      >
        <Text style={styles.saveLabel}>Save</Text>
      </TouchableOpacity>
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
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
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
  save: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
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
