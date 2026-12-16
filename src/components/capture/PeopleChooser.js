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
 */

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/** Draft wording (058): only "nobody to pick yet" is the spec's. */
export const PEOPLE_LINES = {
  title: 'Specific people',
  loading: 'Getting your people…',
  none: 'There is nobody to pick yet. Friends and family you connect with will appear here.',
  failed: 'Your people could not be loaded. Nothing was saved.',
  noMatch: 'Nobody matches that search.',
};

/**
 * @param {object} props
 * @param {'loading'|'ready'|'failed'} props.status  Where the caller's read of the people is.
 * @param {{userId: string, name: string}[]} [props.people]  The connections, when `ready`;
 *   an empty list means nobody to pick yet.
 * @param {(userIds: string[]) => void} props.onSave  Save: the ticked ids, never empty, only
 *   ids still in `people`, in the list's order.
 * @param {() => void} props.onBack  Back to the sheet's choices; nothing is saved.
 */
export default function PeopleChooser({ status, people = [], onSave, onBack }) {
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState(() => new Set());

  const ready = status === 'ready';
  // Only ids still in the list count -- a list that changed under the ticks never saves a stranger.
  const chosen = useMemo(
    () => (ready ? people.filter((p) => ticked.has(p.userId)).map((p) => p.userId) : []),
    [ready, people, ticked],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? people.filter((p) => p.name.toLocaleLowerCase().includes(q)) : people;
  }, [people, query]);

  const toggle = (userId) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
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
          <ActivityIndicator size="small" color="#8E8E93" />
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
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#8E8E93" />
          <TextInput
            testID="people-search"
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor="#8E8E93"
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
                  {on && <Ionicons name="checkmark" size={20} color="#2B7DE9" />}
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
        <Ionicons name="chevron-back" size={18} color="#8E8E93" />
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
const styles = StyleSheet.create({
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
    color: '#8E8E93',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1C1C1E',
    marginTop: 4,
    marginBottom: 12,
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
    borderColor: '#E5E5EA',
    backgroundColor: '#F2F2F7',
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#1C1C1E',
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
    borderColor: '#E5E5EA',
    backgroundColor: '#FFFFFF',
  },
  rowTicked: {
    borderColor: '#2B7DE9',
    backgroundColor: '#F2F7FF',
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  note: {
    fontSize: 13,
    color: '#8E8E93',
    marginBottom: 8,
  },
  error: {
    fontSize: 13,
    color: '#FF3B30',
    marginBottom: 8,
  },
  save: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: '#2B7DE9',
  },
  saveDisabled: {
    opacity: 0.4,
  },
  saveLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

export { PeopleChooser };
