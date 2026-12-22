/**
 * EventDetailScreen — view a single event; RSVP (guest) or manage (host).
 *
 * Layout: themed hero header → details (time / location map / host) →
 * description → guests → sticky role-aware action bar. RSVP is optimistic
 * (updates immediately, reverts on failure), matching the web app.
 */

import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Share,
  Modal,
  ImageBackground,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import PlaceMapPreview from '../components/map/PlaceMapPreview';
import Avatar from '../components/Avatar';
import { GuestAvatarRow, RsvpBar, RsvpPill, EventMemoriesBlock } from '../components/events';
import { EventsApi } from '../api';
import {
  getTemplate,
  templateColours,
  statusMeta,
  getGuestCounts,
  formatEventDate,
  formatEventTime,
  eventErrorMessage,
  isEventDayPassed,
} from '../data/eventsData';
import {
  GUESTS_TITLE,
  ANSWER_NOT_SENT_TEXT,
  EVENT_MARK_CANCELLED,
  EVENT_NOT_FOR_YOU_TEXT,
  EVENT_LOAD_NEEDS_CONNECTION,
  EVENT_LOAD_FAILED_TEXT,
  GUESTS_RETRY_TEXT,
  cancelledByText,
  CANCEL_CONFIRM_TITLE,
  CANCEL_CONFIRM_MESSAGE,
  CANCEL_CONFIRM_YES,
  CANCEL_CONFIRM_NO,
  CANCEL_NEEDS_CONNECTION,
  DELETE_NEEDS_CONNECTION,
} from '../components/events/eventWording';
import isOffline from '../utils/isOffline';
import { eventMarkText } from '../components/events/eventMark';
import { eventShareLinks } from '../navigation/eventLink';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { submitAnswer, flushAnswer, pendingAnswerFor, subscribeToAnswers } from '../data/pendingAnswers';


const GuestListModal = memo(({ visible, event, onClose }) => {
  const styles = useStyles();
  const { palette } = useLook();
  const counts = getGuestCounts(event);
  const guests = event?.guests || [];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.guestSheet}>
          <View style={styles.guestSheetHeader}>
            <Text style={styles.guestSheetTitle}>Guests</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={palette.textSlateSecondary} />
            </TouchableOpacity>
          </View>
          <View style={styles.countsRow}>
            {['going', 'maybe', 'declined', 'invited'].map((s) => {
              const meta = statusMeta(s, palette);
              return (
                <View key={s} style={styles.countChip}>
                  <Text style={[styles.countNum, { color: meta.color }]}>{counts[s]}</Text>
                  <Text style={styles.countLabel}>{meta.label}</Text>
                </View>
              );
            })}
          </View>
          <ScrollView style={styles.guestScroll}>
            {guests.map((g) => {
              return (
                <View key={g.id} style={styles.guestRow}>
                  {/* Initials when a guest has no photo, never a stranger's face (055 User
                      Story 3 item 5). */}
                  <Avatar src={g.avatar} name={g.name} size={40} style={styles.guestAvatar} />
                  <Text style={styles.guestName}>{g.name}</Text>
                  <RsvpPill status={g.status} size="sm" />
                </View>
              );
            })}
            {guests.length === 0 && <Text style={styles.noGuests}>No guests invited yet.</Text>}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
});
GuestListModal.displayName = 'GuestListModal';

export default function EventDetailScreen() {
  const styles = useStyles();
  const { palette } = useLook();
  const navigation = useNavigation();
  const route = useRoute();
  const { eventId, event: initialEvent } = route.params || {};

  const [event, setEvent] = useState(initialEvent || null);
  const [isLoading, setIsLoading] = useState(!initialEvent);
  const [rsvpPending, setRsvpPending] = useState(false);
  const [showGuests, setShowGuests] = useState(false);
  const [rsvpMessage, setRsvpMessage] = useState('');
  // A host action (cancel) that was refused or could not be sent.
  const [hostMessage, setHostMessage] = useState('');
  // The Hub answers an outsider, a removed event and an unknown id with the same empty 404.
  const [notForYou, setNotForYou] = useState(false);
  // Why an event opened from a link could not be read: 'offline', 'failed' or ''.
  const [loadProblem, setLoadProblem] = useState('');
  // The event ids this screen has already told the Hub about, so a reload never calls seen twice.
  const seenSent = useRef(new Set());

  const loadEvent = useCallback(async () => {
    if (!eventId) return;
    try {
      if (EventsApi.isAuthenticated()) {
        const fresh = await EventsApi.getEvent(eventId);
        if (fresh) {
          // An answer still waiting to be sent stays what the screen shows.
          const waiting = pendingAnswerFor(fresh.id);
          setNotForYou(false);
          setLoadProblem('');
          setEvent(waiting ? { ...fresh, rsvp: waiting.status } : fresh);
          return;
        }
      }
      // Nothing to fall back to: the list passes the event in via route params,
      // and inventing one here would show the user somebody else's demo data.
    } catch (err) {
      if (err?.status === 404) {
        // Nothing about the event stays on screen, not even one passed in by the route.
        setEvent(null);
        setNotForYou(true);
        return;
      }
      setLoadProblem(isOffline(err) ? 'offline' : 'failed');
      console.warn('[EventDetail] load failed:', err?.status, err?.code, err?.message);
    } finally {
      setIsLoading(false);
    }
  }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Refresh from the API on focus so RSVP/edits stay in sync.
    const unsub = navigation.addListener('focus', loadEvent);
    if (!initialEvent) loadEvent();
    return unsub;
  }, [navigation, loadEvent, initialEvent]);

  // 070: coming back from the memories or add pages (blur, then focus) asks the block to read again.
  // The very first focus does not: the block has just fetched.
  const [memoriesRefresh, setMemoriesRefresh] = useState(0);
  useEffect(() => {
    let blurred = false;
    const offBlur = navigation.addListener('blur', () => { blurred = true; });
    const offFocus = navigation.addListener('focus', () => {
      if (!blurred) return;
      blurred = false;
      setMemoriesRefresh((n) => n + 1);
    });
    return () => { offBlur?.(); offFocus?.(); };
  }, [navigation]);

  const isHost = event && (event.tab === 'my' || event.tab === 'drafts');

  // A guest opening the event tells the Hub once, whatever its status: a guest who was taken
  // off sees it as cancelled, and the Hub only lets it leave their Invites tab on this call.
  // Best effort -- opening never waits on it or fails because of it. A failed call is tried
  // again on the next focus.
  const seenTarget = useRef({ id: null, isHost: true });
  seenTarget.current = { id: event?.id, isHost: !!isHost };
  const trySeen = useCallback(() => {
    const { id, isHost: host } = seenTarget.current;
    if (!id || host || !EventsApi.isAuthenticated()) return;
    if (seenSent.current.has(id)) return;
    seenSent.current.add(id);
    Promise.resolve(EventsApi.markSeen(id))
      .then(() => setEvent((e) => (e && e.id === id ? { ...e, mark: null } : e)))
      .catch(() => { seenSent.current.delete(id); });
  }, []);

  useEffect(() => {
    trySeen();
  }, [event?.id, isHost, trySeen]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', trySeen);
    return unsub;
  }, [navigation, trySeen]);

  // The answer store reports back here: sent, still offline, or refused.
  useEffect(() => {
    const unsub = subscribeToAnswers((change) => {
      if (change.eventId !== eventId) return;
      setRsvpPending(false);
      if (change.type === 'sent') {
        setRsvpMessage('');
        if (change.event) setEvent(change.event);
      } else if (change.type === 'offline') {
        setRsvpMessage(ANSWER_NOT_SENT_TEXT);
      } else {
        setEvent((e) => (e ? { ...e, rsvp: change.previous } : e));
        setRsvpMessage(eventErrorMessage(change.error));
      }
    });
    return unsub;
  }, [eventId]);

  // Opening the event, and coming back to it, sends an answer still waiting.
  useEffect(() => {
    if (!eventId) return undefined;
    const waiting = pendingAnswerFor(eventId);
    if (waiting) {
      setEvent((e) => (e ? { ...e, rsvp: waiting.status } : e));
      setRsvpMessage(ANSWER_NOT_SENT_TEXT);
      flushAnswer(eventId);
    }
    return undefined;
  }, [eventId]);

  useEffect(() => {
    if (!eventId) return undefined;
    const unsub = navigation.addListener('focus', () => flushAnswer(eventId));
    return unsub;
  }, [navigation, eventId]);

  const handleRsvp = useCallback(
    async (status) => {
      if (!event || rsvpPending) return;
      const previous = event.rsvp;
      // Optimistic update.
      setEvent((e) => ({ ...e, rsvp: status }));
      if (EventsApi.isAuthenticated()) {
        setRsvpPending(true);
        setRsvpMessage('');
        await submitAnswer(event.id, status, previous);
      }
    },
    [event, rsvpPending]
  );

  const handleShare = useCallback(async () => {
    if (!event) return;
    try {
      const links = eventShareLinks(event.id);
      await Share.share({
        message: `You're invited: ${event.title}\n${formatEventDate(event.date)} at ${formatEventTime(
          event.date
        )}${event.location?.name ? `\n${event.location.name}` : ''}\n${links.web}\n${links.app}`,
      });
    } catch {
      /* user dismissed */
    }
  }, [event]);

  const handleInvite = useCallback(
    () => navigation.navigate('EventGuests', { eventId: event.id, guests: event.guests || [] }),
    [navigation, event]
  );

  const handleEdit = useCallback(
    () => navigation.navigate('EventForm', { mode: 'edit', event }),
    [navigation, event]
  );

  // 070: the memories page and the Add page open from the block. Their routes ('EventMemories',
  // 'AddEventMemory') are registered by later tasks (T050, T052); until then a tap does nothing.
  const openMemoryRoute = useCallback(
    (name) => {
      if (!event || !navigation.getState?.()?.routeNames?.includes(name)) return;
      navigation.navigate(name, { eventId: event.id, event });
    },
    [navigation, event]
  );
  const openMemories = useCallback(() => openMemoryRoute('EventMemories'), [openMemoryRoute]);
  const openAddMemory = useCallback(() => openMemoryRoute('AddEventMemory'), [openMemoryRoute]);

  const handleDelete = useCallback(() => {
    if (!event) return;
    Alert.alert('Delete event?', `"${event.title}" will be permanently removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            if (EventsApi.isAuthenticated()) await EventsApi.deleteEvent(event.id);
            navigation.goBack();
          } catch (err) {
            // A guest taken off still counts on the server, so it may refuse (event_has_guests).
            Alert.alert('Could not delete', isOffline(err) ? DELETE_NEEDS_CONNECTION : eventErrorMessage(err));
          }
        },
      },
    ]);
  }, [event, navigation]);

  const handleCancelEvent = useCallback(() => {
    if (!event) return;
    Alert.alert(CANCEL_CONFIRM_TITLE, CANCEL_CONFIRM_MESSAGE, [
      { text: CANCEL_CONFIRM_NO, style: 'cancel' },
      {
        text: CANCEL_CONFIRM_YES,
        style: 'destructive',
        onPress: async () => {
          setHostMessage('');
          try {
            const updated = await EventsApi.cancelEvent(event.id);
            // Keep the host's own view of the event (tab) when the answer omits it.
            setEvent((e) => (updated ? { ...e, ...updated, tab: e?.tab ?? updated.tab } : e));
          } catch (err) {
            setHostMessage(isOffline(err) ? CANCEL_NEEDS_CONNECTION : eventErrorMessage(err));
          }
        },
      },
    ]);
  }, [event]);

  if (notForYou) {
    return (
      <SafeAreaView style={styles.loadingContainer} testID="event-not-for-you">
        <Text style={styles.notForYou}>{EVENT_NOT_FOR_YOU_TEXT}</Text>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={palette.primaryText} />
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!event && loadProblem) {
    return (
      <SafeAreaView style={styles.loadingContainer} testID="event-load-failed">
        <Text style={styles.notForYou}>
          {loadProblem === 'offline' ? EVENT_LOAD_NEEDS_CONNECTION : EVENT_LOAD_FAILED_TEXT}
        </Text>
        <TouchableOpacity onPress={loadEvent} accessibilityRole="button" testID="event-load-retry">
          <Text style={styles.notForYou}>{GUESTS_RETRY_TEXT}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={palette.primaryText} />
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (isLoading || !event) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={palette.primaryText} />
      </SafeAreaView>
    );
  }

  const template = getTemplate(event.templateId);
  const colours = templateColours(template, palette);
  const cover = event.coverImage || template.cover;
  const counts = getGuestCounts(event);

  const isCancelled = event.status === 'cancelled';
  const isDraft = event.status === 'draft' || event.tab === 'drafts';
  // FR-014: after the event's day, Invite and Cancel are not offered.
  const dayPassed = isEventDayPassed(event.date);
  const canInvite = isHost && !isCancelled && !dayPassed;
  const canCancel = isHost && !isCancelled && !isDraft && !dayPassed;
  // FR-017: a draft, or an event with no guests (cancelled or not), is deleted; a published one with guests is cancelled.
  const canDelete = isHost && (isDraft || (event.guests || []).length === 0);
  const canEdit = isHost && !isCancelled;
  // FR-012/FR-013: nobody answers a cancelled event, and a guest taken off sees it as cancelled.
  const canAnswer = !isHost && !isCancelled;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero */}
        <ImageBackground source={{ uri: cover }} style={styles.hero}>
          <View style={styles.heroOverlay} />
          <SafeAreaView edges={['top']} style={styles.heroTop}>
            <TouchableOpacity style={styles.heroBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={palette.onMedia} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.heroBtn} onPress={handleShare}>
              <Ionicons name="share-outline" size={22} color={palette.onMedia} />
            </TouchableOpacity>
          </SafeAreaView>
          <View style={styles.heroContent}>
            <View style={[styles.kicker, { backgroundColor: colours.accent }]}>
              <Ionicons name={template.icon} size={13} color={palette.onMedia} />
              <Text style={styles.kickerText}>{template.name}</Text>
            </View>
            {!!eventMarkText(event) && (
              <Text
                testID="event-mark"
                style={[styles.markTag, eventMarkText(event) === EVENT_MARK_CANCELLED && styles.markCancelled]}
              >
                {eventMarkText(event)}
              </Text>
            )}
            <Text style={styles.heroTitle}>{event.title}</Text>
            {!!event.subtitle && <Text style={styles.heroSubtitle}>{event.subtitle}</Text>}
            <View style={styles.heroMeta}>
              <Ionicons name="calendar" size={14} color={palette.onMedia} />
              <Text style={styles.heroMetaText}>
                {formatEventDate(event.date)} · {formatEventTime(event.date)}
              </Text>
            </View>
          </View>
        </ImageBackground>

        <View style={styles.body}>
          {/* Details */}
          <View style={styles.card}>
            <View style={styles.detailRow}>
              <View style={[styles.detailIcon, { backgroundColor: colours.accentSoft }]}>
                <Ionicons name="time-outline" size={18} color={colours.accentInk} />
              </View>
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>When</Text>
                <Text style={styles.detailValue}>
                  {formatEventDate(event.date)} · {formatEventTime(event.date)}
                </Text>
              </View>
            </View>

            {!!event.location?.name && (
              <View style={styles.detailRow}>
                <View style={[styles.detailIcon, { backgroundColor: colours.accentSoft }]}>
                  <Ionicons name="location-outline" size={18} color={colours.accentInk} />
                </View>
                <View style={styles.detailText}>
                  <Text style={styles.detailLabel}>Where</Text>
                  <Text style={styles.detailValue}>{event.location.name}</Text>
                  {!!event.location.address && (
                    <Text style={styles.detailSub}>{event.location.address}</Text>
                  )}
                </View>
              </View>
            )}

            {event.location?.lat != null && event.location?.lng != null && (
              <PlaceMapPreview lat={event.location.lat} lng={event.location.lng} height={150} />
            )}

            <View style={[styles.detailRow, { marginTop: 12 }]}>
              {/* Initials when the host has no photo, never a stranger's face (055 User
                  Story 3 item 5). */}
              <Avatar src={event.host?.avatar} name={event.host?.name} size={38} style={styles.hostAvatar} />
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>Hosted by</Text>
                <Text style={styles.detailValue}>{event.host?.name || 'Host'}</Text>
              </View>
            </View>
          </View>

          {/* Description */}
          {!!event.description && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>About</Text>
              <Text style={styles.description}>{event.description}</Text>
            </View>
          )}

          {/* 070: Memories from this day. Shows itself only when the Hub answers the memories call. */}
          <EventMemoriesBlock
            eventId={event.id}
            status={event.status}
            refreshKey={memoriesRefresh}
            onSeeAll={openMemories}
            onAdd={openAddMemory}
          />

          {isCancelled && (
            <View style={styles.cancelledBanner}>
              <Text testID="event-cancelled-by" style={styles.cancelledBannerText}>
                {cancelledByText(event.cancelledBy?.name || event.host?.name)}
              </Text>
            </View>
          )}

          {canInvite && (
            <TouchableOpacity style={styles.inviteBtn} onPress={handleInvite} activeOpacity={0.8}>
              <Ionicons name="person-add-outline" size={18} color={palette.textSlateSecondary} />
              <Text style={styles.inviteBtnText}>{GUESTS_TITLE}</Text>
            </TouchableOpacity>
          )}

          {/* Guests */}
          <TouchableOpacity style={styles.card} onPress={() => setShowGuests(true)} activeOpacity={0.85}>
            <View style={styles.guestHeader}>
              <Text style={styles.sectionTitle}>Guests</Text>
              <Text style={styles.guestCount}>
                {counts.going} going · {counts.total} invited
              </Text>
            </View>
            <View style={styles.guestRowWrap}>
              <GuestAvatarRow guests={event.guests} max={6} onPress={() => setShowGuests(true)} />
              <Ionicons name="chevron-forward" size={18} color={palette.iconSlateFaint} />
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Sticky action bar */}
      <SafeAreaView edges={['bottom']} style={styles.actionBarWrap}>
        {isHost && !!hostMessage && (
          <Text testID="event-host-message" style={styles.hostMessage}>{hostMessage}</Text>
        )}
        {isHost ? (
          <View style={styles.actionBar}>
            {canCancel && (
              <TouchableOpacity style={[styles.actionBtn, styles.dangerBtn]} onPress={handleCancelEvent}>
                <Ionicons name="close-circle-outline" size={18} color={palette.dangerStrong} />
                <Text style={[styles.actionText, { color: palette.dangerStrong }]}>Cancel event</Text>
              </TouchableOpacity>
            )}
            {canDelete && (
              <TouchableOpacity style={[styles.actionBtn, styles.dangerBtn]} onPress={handleDelete}>
                <Ionicons name="trash-outline" size={18} color={palette.dangerStrong} />
                <Text style={[styles.actionText, { color: palette.dangerStrong }]}>Delete</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[styles.actionBtn, styles.secondaryBtn]} onPress={handleShare}>
              <Ionicons name="share-outline" size={18} color={palette.textSlateSecondary} />
              <Text style={[styles.actionText, { color: palette.textSlateSecondary }]}>Share</Text>
            </TouchableOpacity>
            {canEdit && (
              <TouchableOpacity style={[styles.actionBtn, styles.primaryBtn]} onPress={handleEdit}>
                <Ionicons name="create-outline" size={18} color={palette.onPrimary} />
                <Text style={[styles.actionText, { color: palette.onPrimary }]}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.guestActionBar}>
            {canAnswer && <RsvpBar value={event.rsvp} onChange={handleRsvp} pending={rsvpPending} />}
            {!!rsvpMessage && <Text style={styles.rsvpMessage}>{rsvpMessage}</Text>}
            <TouchableOpacity style={styles.shareInvite} onPress={handleShare}>
              <Ionicons name="share-outline" size={18} color={palette.primaryText} />
              <Text style={styles.shareInviteText}>Share invite</Text>
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>

      <GuestListModal visible={showGuests} event={event} onClose={() => setShowGuests(false)} />
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.backgroundBlue },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: p.backgroundBlue },
  notForYou: { fontSize: 16, color: p.textSlate, textAlign: 'center', paddingHorizontal: 32, marginBottom: 16 },
  scroll: { paddingBottom: 24 },
  hero: {
    height: 320,
    justifyContent: 'space-between',
  },
  heroOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlaySoft,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  heroBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: p.overlayFaint,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  heroContent: {
    padding: 20,
  },
  kicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  kickerText: { color: p.onMedia, fontSize: 12, fontWeight: '700' },
  markTag: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '700',
    color: p.onMedia,
    backgroundColor: p.overlayFaint,
  },
  markCancelled: { backgroundColor: p.dangerStrong },
  cancelledBanner: { backgroundColor: p.dangerTintEvent, borderRadius: 16, padding: 16 },
  cancelledBannerText: { fontSize: 15, fontWeight: '700', color: p.dangerStrong },
  hostMessage: { fontSize: 13, color: p.textSlateSecondary, paddingHorizontal: 16, paddingTop: 10 },
  rsvpMessage: { fontSize: 13, color: p.textSlateSecondary },
  heroTitle: { color: p.onMedia, fontSize: 28, fontWeight: '800' },
  heroSubtitle: { color: p.onMediaSoft, fontSize: 15, marginTop: 2 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  heroMetaText: { color: p.onMedia, fontSize: 13, fontWeight: '600' },
  body: { padding: 16, gap: 12 },
  card: {
    backgroundColor: p.card,
    borderRadius: 16,
    padding: 16,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  detailIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  hostAvatar: { width: 38, height: 38, borderRadius: 19, marginRight: 12 },
  detailText: { flex: 1 },
  detailLabel: { fontSize: 12, color: p.textEventMuted, fontWeight: '600' },
  detailValue: { fontSize: 15, color: p.textSlate, fontWeight: '600', marginTop: 1 },
  detailSub: { fontSize: 13, color: p.textSlateMuted, marginTop: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: p.textSlate, marginBottom: 8 },
  description: { fontSize: 14, color: p.textSlateSecondary, lineHeight: 21 },
  inviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: p.fillSlateOnPanel,
  },
  inviteBtnText: { fontSize: 14, fontWeight: '700', color: p.textSlateSecondary },
  guestHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  guestCount: { fontSize: 12, color: p.textSlateMuted, fontWeight: '600' },
  guestRowWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  actionBarWrap: {
    backgroundColor: p.surface,
    borderTopWidth: 1,
    borderTopColor: p.lineSlate,
  },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
  },
  guestActionBar: {
    padding: 16,
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
  },
  primaryBtn: { backgroundColor: p.primary },
  secondaryBtn: { backgroundColor: p.fillSlateOnPanel },
  dangerBtn: { backgroundColor: p.dangerTintEvent, borderWidth: 1, borderColor: p.dangerEdge },
  actionText: { fontSize: 14, fontWeight: '700' },
  shareInvite: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  shareInviteText: { color: p.primaryText, fontSize: 14, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: p.overlayLight, justifyContent: 'flex-end' },
  guestSheet: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    maxHeight: '75%',
  },
  guestSheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  guestSheetTitle: { fontSize: 18, fontWeight: '700', color: p.textSlate },
  countsRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 16 },
  countChip: { alignItems: 'center', flex: 1 },
  countNum: { fontSize: 20, fontWeight: '800' },
  countLabel: { fontSize: 11, color: p.textSlateMuted, marginTop: 2 },
  guestScroll: { maxHeight: 360 },
  guestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: p.lineSlateFaint,
  },
  guestAvatar: { width: 40, height: 40, borderRadius: 20 },
  guestName: { flex: 1, fontSize: 15, color: p.textSlate, fontWeight: '500' },
  noGuests: { fontSize: 14, color: p.textEventMuted, textAlign: 'center', paddingVertical: 24 },
}));
