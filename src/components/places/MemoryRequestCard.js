/**
 * MemoryRequestCard (053 T005, US1) -- "Ask for a memory" / "Ask about this": the real
 * person-picker, sending a real `POST /api/v1/memory-requests` per person chosen.
 *
 * Replaces the old prototype card of the same name, which held its own invented
 * `potentialRecipients` and a `console.log`-only send (FR-012: no invented person, memory,
 * question or success message may remain in Places). The picker itself now comes from
 * `useAskablePeople`, which reuses the Family and Friends services and fails closed
 * (FR-003): when the list cannot be loaded, nothing is shown and nothing can be sent.
 *
 * Words are exactly `contracts/screens.md`'s: "Ask for a memory" (the header), "Who should we
 * ask?", the two group labels, "Add family or friends first.", "Couldn't load your family and
 * friends." with Try again, "Your question was sent to <name>.", and "Not sent to <names>.
 * Try again." A partial failure never claims "sent" for someone it was not stored for (US1
 * scenario 4) -- the two lines can both show, each true on its own.
 *
 * An inline overlay (not its own `<Modal>`), matching `MemoryDetailModal.js`: this card is
 * opened from places that are themselves already inside a native `Modal`
 * (`YearMemoriesModal.js`, `PlacesScreen.js`'s place detail), and nesting a second native
 * `Modal` over one still open is the "blank screen" bug `YearMemoriesModal.js` already
 * documents avoiding.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, TextInput, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAskablePeople } from '../../hooks/useAskablePeople';
import { createMemoryRequest } from '../../api/PlacesApi';
import DerivativeImage from '../media/DerivativeImage';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';


const MESSAGE_LIMIT = 500;

/** "Omar" / "Omar and Mike" / "Omar, Mike and Layla" -- plain-English joins, never a comma list alone. */
export function joinNames(names) {
  const list = (names || []).filter(Boolean);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} and ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

const PersonRow = React.memo(({ person, selected, onToggle }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <TouchableOpacity
    testID={`askable-person-${person.id}`}
    style={[styles.personRow, selected && styles.personRowSelected]}
    onPress={() => onToggle(person.id)}
    accessibilityRole="checkbox"
    accessibilityState={{ checked: selected }}
  >
    {person.avatar ? (
      <Image source={{ uri: person.avatar }} style={styles.personAvatar} />
    ) : (
      <View style={[styles.personAvatar, styles.personAvatarFallback]}>
        <Text style={styles.personAvatarInitial}>{(person.name || '?').charAt(0).toUpperCase()}</Text>
      </View>
    )}
    <Text style={styles.personName} numberOfLines={1}>{person.name}</Text>
    <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
      {selected && <Ionicons name="checkmark" size={14} color={palette.onPrimary} />}
    </View>
  </TouchableOpacity>
);
});

/**
 * @param {object} props
 * @param {boolean} props.visible
 * @param {object} props.place - the place being asked about ({id, name, years}); drives
 *   "Have memories here" and is sent as `placeId`/`placeName`.
 * @param {object} [props.memory] - the specific memory this question is about, when opened
 *   from "Ask about this" on a memory. Only its id and a small preview are used here;
 *   `memory.entryId` (or `.id`) becomes `aboutEntryId`.
 * @param {() => void} props.onClose
 * @param {(outcome: {sentNames: string[], failedNames: string[]}) => void} [props.onSent]
 */
export default function MemoryRequestCard({ visible, place, memory, onClose, onSent }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { people, isEmpty, isLoading, error, retry } = useAskablePeople(place);
  const [selectedIds, setSelectedIds] = useState([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  // null while composing; set once a send has been attempted.
  const [result, setResult] = useState(null);

  const aboutEntryId = memory?.entryId || memory?.id || undefined;

  // A fresh question each time the sheet opens, or when it opens about a different place or
  // memory -- carrying a previous attempt's selection over would silently ask the wrong
  // people about the wrong thing.
  useEffect(() => {
    if (visible) {
      setSelectedIds([]);
      setMessage('');
      setResult(null);
    }
  }, [visible, place?.id, aboutEntryId]);

  const allPeople = useMemo(
    () => (people ? [...people.hasMemoriesHere, ...people.familyAndFriends] : []),
    [people]
  );

  const toggle = useCallback((id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const canSend = selectedIds.length > 0 && message.trim().length > 0 && !sending;

  const handleSend = useCallback(async () => {
    if (!canSend) return;
    setSending(true);
    const targets = allPeople.filter((p) => selectedIds.includes(p.id));
    const text = message.trim();

    const outcomes = await Promise.allSettled(
      targets.map((p) =>
        createMemoryRequest({
          placeId: place?.id,
          requestedFromId: p.id,
          placeName: place?.name,
          message: text,
          aboutEntryId,
        })
      )
    );

    const sentNames = [];
    const failed = []; // { id, name }
    outcomes.forEach((outcome, i) => {
      if (outcome.status === 'fulfilled') sentNames.push(targets[i].name);
      else failed.push(targets[i]);
    });

    setSending(false);
    setResult({ sentNames, failedNames: failed.map((f) => f.name) });
    // US1 scenario 4: keep the words, and only the ones it was not sent to selected, so Try
    // again retries just those -- never re-sends a question that already landed.
    setSelectedIds(failed.map((f) => f.id));
    onSent?.({ sentNames, failedNames: failed.map((f) => f.name) });
  }, [canSend, allPeople, selectedIds, message, place, aboutEntryId, onSent]);

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton} testID="ask-close-button">
            <Ionicons name="close" size={24} color={palette.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ask for a memory</Text>
          <View style={{ width: 32 }} />
        </View>

        <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
          {!!memory && (
            <View style={styles.memoryPreview}>
              {memory.media?.[0] && (
                <DerivativeImage media={memory.media[0]} style={styles.memoryPreviewImage} />
              )}
              <Text style={styles.memoryPreviewText} numberOfLines={2}>
                {memory.caption || `${memory.author?.name || 'Their'} memory`}
              </Text>
            </View>
          )}

          {result && result.sentNames.length > 0 && (
            <Text style={styles.sentText} testID="ask-sent-message">
              {`Your question was sent to ${joinNames(result.sentNames)}.`}
            </Text>
          )}
          {result && result.failedNames.length > 0 && (
            <View style={styles.failedBanner}>
              <Text style={styles.failedText} testID="ask-failed-message">
                {`Not sent to ${joinNames(result.failedNames)}. Try again.`}
              </Text>
            </View>
          )}

          <Text style={styles.sectionTitle}>Who should we ask?</Text>

          {isLoading && (
            <ActivityIndicator style={styles.loading} color={palette.primaryText} testID="askable-loading" />
          )}

          {!isLoading && error && (
            <View style={styles.errorState} testID="askable-error">
              <Ionicons name="cloud-offline-outline" size={32} color={palette.danger} />
              <Text style={styles.errorText}>Couldn't load your family and friends.</Text>
              <TouchableOpacity style={styles.retryButton} onPress={retry} testID="askable-retry">
                <Ionicons name="refresh" size={16} color={palette.onPrimary} />
                <Text style={styles.retryButtonText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}

          {!isLoading && !error && isEmpty && (
            <Text style={styles.emptyText} testID="askable-empty">Add family or friends first.</Text>
          )}

          {!isLoading && !error && !isEmpty && people && (
            <>
              {people.hasMemoriesHere.length > 0 && (
                <View style={styles.group}>
                  <Text style={styles.groupLabel}>Have memories here</Text>
                  {people.hasMemoriesHere.map((p) => (
                    <PersonRow key={p.id} person={p} selected={selectedIds.includes(p.id)} onToggle={toggle} />
                  ))}
                </View>
              )}
              {people.familyAndFriends.length > 0 && (
                <View style={styles.group}>
                  <Text style={styles.groupLabel}>Family and friends</Text>
                  {people.familyAndFriends.map((p) => (
                    <PersonRow key={p.id} person={p} selected={selectedIds.includes(p.id)} onToggle={toggle} />
                  ))}
                </View>
              )}
            </>
          )}

          {!isLoading && !error && !isEmpty && people && (
            <View style={styles.messageSection}>
              <Text style={styles.sectionTitle}>What do you want to know?</Text>
              <TextInput
                testID="ask-message-input"
                style={styles.messageInput}
                placeholder="Ask something..."
                placeholderTextColor={palette.textSecondary}
                value={message}
                onChangeText={(t) => setMessage(t.slice(0, MESSAGE_LIMIT))}
                multiline
                numberOfLines={3}
                maxLength={MESSAGE_LIMIT}
              />
            </View>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>

        {!isLoading && !error && !isEmpty && people && (
          <View style={styles.footer}>
            <TouchableOpacity
              testID="ask-send-button"
              style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!canSend}
            >
              {sending ? (
                <ActivityIndicator color={palette.onPrimary} size="small" />
              ) : (
                <>
                  <Ionicons name="send" size={16} color={palette.onPrimary} />
                  <Text style={styles.sendButtonText}>
                    {selectedIds.length > 1 ? 'Send questions' : 'Send question'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.backgroundBlue,
    zIndex: 20,
  },
  container: {
    flex: 1,
    backgroundColor: p.backgroundBlue,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.surface,
    borderBottomWidth: 1,
    borderBottomColor: p.lineGrey,
  },
  closeButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.text,
  },
  content: {
    flex: 1,
    padding: 16,
  },

  memoryPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    backgroundColor: p.surface,
    borderRadius: 12,
    marginBottom: 16,
  },
  memoryPreviewImage: {
    width: 52,
    height: 52,
    borderRadius: 8,
  },
  memoryPreviewText: {
    flex: 1,
    fontSize: 13,
    color: p.text,
  },

  sentText: {
    fontSize: 14,
    fontWeight: '600',
    color: p.successGreen,
    marginBottom: 12,
  },
  failedBanner: {
    marginBottom: 12,
  },
  failedText: {
    fontSize: 14,
    fontWeight: '600',
    color: p.dangerStrong,
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: p.text,
    marginBottom: 10,
  },

  loading: {
    marginVertical: 24,
  },

  errorState: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  errorText: {
    fontSize: 14,
    color: p.text,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: p.primary,
  },
  retryButtonText: {
    color: p.onPrimary,
    fontSize: 13,
    fontWeight: '600',
  },

  emptyText: {
    fontSize: 14,
    color: p.textSecondary,
    textAlign: 'center',
    paddingVertical: 24,
  },

  group: {
    marginBottom: 16,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: p.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 4,
  },
  personRowSelected: {
    backgroundColor: p.requestTintSoft,
  },
  personAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  personAvatarFallback: {
    backgroundColor: p.placesSlate,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personAvatarInitial: {
    color: p.onPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
  personName: {
    flex: 1,
    fontSize: 14,
    color: p.text,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: p.lineGrey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: p.primary,
    borderColor: p.primary,
  },

  messageSection: {
    marginTop: 8,
  },
  messageInput: {
    backgroundColor: p.surface,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: p.text,
    minHeight: 80,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: p.lineGrey,
  },

  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: p.lineGrey,
    backgroundColor: p.surface,
  },
  sendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: p.primary,
    paddingVertical: 12,
    borderRadius: 12,
  },
  sendButtonDisabled: {
    backgroundColor: p.fillDisabled,
  },
  sendButtonText: {
    color: p.onPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
}));
