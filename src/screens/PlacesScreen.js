/**
 * PlacesScreen - Matches web app design
 * 
 * Shows places with:
 * - Filter tabs (Everyone, Family, Friends) -- re-count the loaded places, no new request
 * - Search box
 * - 077: "Your Places" panel top, a sort control, group rows, place cards
 *   (components/places/PlaceCard) with one row per year, and a picture credits link
 * - 079: the calm look -- no header picture, no "Places in <city>" heading or per-city sort (the
 *   one panel sort), group rows draw only the country flag, credits only for pictures shown
 * - Detail view with image carousel and map
 * - YearMemoriesModal showing memories from specific years
 * - "I was here" indicators
 * - Memory request functionality
 */

import React, { useState, memo, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  TextInput,
  Dimensions,
  Modal,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { getPlacesWithPictures, getPlace } from '../api/PlacesApi';
import { YearMemoriesModal, ThenNowComparison, PlaceGroupHeader, PlaceCard, PlaceTray } from '../components/places';
import { placesColours, usePlacesColours } from '../components/places/placesTheme';
import { buildPlacesTree, visibleRows, pruneOpenKeys, firstPlacePath, groupPlaceRuns, SORTS } from '../utils/placesTree';
import PlaceDetailsExplorer from '../components/places/PlaceDetailsExplorer';
import PlacesAudienceSwitch from '../components/places/PlacesAudienceSwitch';
import MemoryDetailModal from '../components/places/MemoryDetailModal';
import { pickThenNow } from '../utils/thenNow';
import MemoryRequestCard from '../components/places/MemoryRequestCard';
import MemoryQuestionCard from '../components/requests/MemoryQuestionCard';
import { useMemoryQuestionsSummary } from '../hooks/useMemoryQuestionsSummary';
import { memoryAnswerParams } from '../utils/memoryAnswerParams';
import PlaceMapPreview from '../components/map/PlaceMapPreview';
import Avatar from '../components/Avatar';
import DerivativeImage from '../components/media/DerivativeImage';
import { ViewportScrollView, ViewportTile } from '../components/media/ViewportLists';
import { useLook } from '../theme/LookProvider';
import { ScreenStylesService } from '../services/ScreenStylesService';
import { getPlacesStyle } from '../components/places/styles/registry';
// 082 style registrations: one import line per style, each registers itself (FR-004).
import '../components/places/styles/tree';
import '../components/places/styles/cards';
import { cardsCredits } from '../components/places/styles/cards/cardsCredits';
import { makeStyles } from '../theme/makeStyles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// 077 (FR-016): the three orders, in the order a tap on a sort control steps through them.
const SORT_LABELS = { memories: 'Most memories', recent: 'Recently visited', name: 'A to Z' };

// A Wikimedia source page: commons.wikimedia.org, any other *.wikimedia.org or *.wikipedia.org host.
const WIKIMEDIA = /^https?:\/\/([^/]+\.)?(wikimedia|wikipedia)\.org\//i;
// A licence page is opened only when it is a plain web address (FR-022), as the source link is.
const WEB_URL = /^https?:\/\//i;
// 082: the id of the first place in a tree, in the order the tree lists them.
const firstPlaceId = (tree) => {
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.kind === 'place') return node.place?.id ?? null;
      const found = walk(node.children || []);
      if (found) return found;
    }
    return null;
  };
  return walk(tree.children);
};

/**
 * The Wikimedia pictures (FR-022) of the drawn rows. Every candidate of each drawn place photo
 * list is credited, so a picture drawn after a fallback is credited too. 079 (FR-015): group rows
 * draw only the country flag (no picture to credit), so the state, city and landmark pictures that
 * stay stored are not listed.
 */
const shownCredits = (rows) => {
  const seen = new Set();
  const credits = [];
  const add = (item) => {
    const picture = item && item.picture;
    if (!picture || !picture.sourceUrl) return;
    if (!WIKIMEDIA.test(String(picture.sourceUrl))) return;
    const key = picture.sourceUrl;
    if (seen.has(key)) return;
    seen.add(key);
    credits.push(picture);
  };
  for (const row of rows) {
    if (row.kind !== 'group') (row.node.photos || []).forEach(add);
  }
  return credits;
};

/**
 * 082 (FR-015, FR-009, FR-019): the one-line top of Places, the same in every style. The audience
 * switch (text only), then a search button, a sort button and the avatar. Search opens a full-width
 * field on the same line (the switch gives way to it); closing clears the text. Sort opens a small
 * menu of the three orders with a tick on the current one. Every control is at least 44 by 44.
 */
const PlacesTop = memo(({ user, button, onButtonChange, searchQuery, onSearchChange, sort, onSortChange, onAvatarPress }) => {
  const { palette } = useLook();
  const { TEXT_MUTED } = usePlacesColours();
  const styles = useStyles();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  // Where the menu sits: just below the top line. It is drawn in a Modal (outside the top's
  // bounds, so Android delivers its touches); the anchor is measured when it opens.
  const topRef = useRef(null);
  const [menuTop, setMenuTop] = useState(110);
  const toggleSort = useCallback(() => {
    if (!sortOpen && topRef.current && typeof topRef.current.measureInWindow === 'function') {
      topRef.current.measureInWindow((x, y, w, h) => {
        if (Number.isFinite(y) && Number.isFinite(h) && h > 0) setMenuTop(y + h);
      });
    }
    setSortOpen((open) => !open);
  }, [sortOpen]);

  const closeSearch = useCallback(() => {
    onSearchChange('');
    setSearchOpen(false);
  }, [onSearchChange]);
  const openSearch = useCallback(() => {
    setSortOpen(false);
    setSearchOpen(true);
  }, []);
  const pickSort = useCallback((key) => {
    onSortChange(key);
    setSortOpen(false);
  }, [onSortChange]);

  return (
    <View testID="places-top" style={styles.top} ref={topRef} collapsable={false}>
      <View style={styles.topLine}>
        {searchOpen ? (
          <>
            <View style={styles.searchField}>
              <Ionicons name="search" size={18} color={TEXT_MUTED} style={styles.searchIcon} />
              <TextInput
                testID="places-search-input"
                style={styles.searchInput}
                placeholder="Search countries, cities or places..."
                placeholderTextColor={TEXT_MUTED}
                value={searchQuery}
                onChangeText={onSearchChange}
                autoFocus
              />
            </View>
            <TouchableOpacity
              testID="places-search-close"
              style={styles.topButton}
              onPress={closeSearch}
              accessibilityRole="button"
              accessibilityLabel="Close search"
            >
              <Ionicons name="close" size={22} color={palette.text} />
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.topSwitch}>
              <PlacesAudienceSwitch value={button} onChange={onButtonChange} compact />
            </View>
            <TouchableOpacity
              testID="places-search-toggle"
              style={styles.topButton}
              onPress={openSearch}
              accessibilityRole="button"
              accessibilityLabel="Search places"
            >
              <Ionicons name="search" size={22} color={palette.text} />
            </TouchableOpacity>
            <TouchableOpacity
              testID="places-sort-toggle"
              style={styles.topButton}
              onPress={toggleSort}
              accessibilityRole="button"
              accessibilityLabel={`Sort places, now ${SORT_LABELS[sort]}`}
              accessibilityState={{ expanded: sortOpen }}
            >
              <Ionicons name="swap-vertical" size={22} color={palette.text} />
            </TouchableOpacity>
            <TouchableOpacity
              testID="places-avatar"
              style={styles.topButton}
              onPress={onAvatarPress}
              accessibilityRole="button"
              accessibilityLabel="Your profile"
            >
              {/* The signed-in person's own avatar: initials when there is no photo, never a
                  stranger's face (055 User Story 3 item 5). */}
              <Avatar src={user?.avatarUrl} name={user?.name} size={36} style={styles.headerAvatar} />
            </TouchableOpacity>
          </>
        )}
      </View>
      {sortOpen && !searchOpen ? (
        <Modal transparent visible animationType="none" onRequestClose={() => setSortOpen(false)} statusBarTranslucent>
          <Pressable
            testID="places-sort-backdrop"
            style={styles.sortBackdrop}
            onPress={() => setSortOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close sort menu"
          />
          <View testID="places-sort-menu" style={[styles.sortMenu, { top: menuTop }]} accessibilityRole="menu">
            {SORTS.map((key) => (
              <TouchableOpacity
                key={key}
                testID={`places-sort-option-${key}`}
                style={styles.sortOption}
                onPress={() => pickSort(key)}
                accessibilityRole="menuitem"
                accessibilityState={{ selected: sort === key }}
              >
                <Text style={[styles.sortOptionText, sort === key && styles.sortOptionTextCurrent]}>{SORT_LABELS[key]}</Text>
                {sort === key ? <Ionicons name="checkmark" size={18} color={palette.text} /> : null}
              </TouchableOpacity>
            ))}
          </View>
        </Modal>
      ) : null}
    </View>
  );
});

/**
 * Avatar group for year visitors
 */
const AvatarGroup = memo(({ avatars, maxVisible = 4 }) => {
  const styles = useStyles();
  const visibleAvatars = avatars.slice(0, maxVisible);
  const extraCount = avatars.length - maxVisible;

  return (
    <View style={styles.avatarGroup}>
      {visibleAvatars.map((uri, index) => (
        <Image
          key={index}
          source={{ uri }}
          style={[
            styles.miniAvatar,
            { marginLeft: index === 0 ? 0 : -10, zIndex: avatars.length - index },
          ]}
        />
      ))}
      {extraCount > 0 && (
        <View style={[styles.miniAvatar, styles.avatarExtra, { marginLeft: -10 }]}>
          <Text style={styles.avatarExtraText}>+{extraCount}</Text>
        </View>
      )}
    </View>
  );
});

/**
 * Image carousel for place detail
 */
const ImageCarousel = memo(({ photos }) => {
  const styles = useStyles();
  const [currentIndex, setCurrentIndex] = useState(0);

  const handleScroll = (event) => {
    const slideWidth = SCREEN_WIDTH - 32;
    const index = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
    setCurrentIndex(index);
  };

  return (
    <View style={styles.carouselContainer}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {photos.map((photo, index) => (
          <DerivativeImage
            key={photo.id || index}
            media={photo}
            variant="display"
            style={styles.carouselImage}
            resizeMode="cover"
          />
        ))}
      </ScrollView>
      
      {/* Pagination dots */}
      <View style={styles.paginationDots}>
        {photos.map((_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              currentIndex === index && styles.dotActive,
            ]}
          />
        ))}
      </View>
    </View>
  );
});

/**
 * Place detail modal
 */
const PlaceDetailModal = memo(({
  place, visible, onClose, onOpenMemory, onAskForMemory,
  // 053 T010: the Hub's real pending questions about this place in general (no specific
  // memory) -- `questionsForPlace` resolves them; `undefined` draws none (no mock for place-
  // level questions ever existed).
  questionsForPlace, onAnswerRealQuestion, onNotNowQuestion, questionBusyId, questionFailedId,
}) => {
  const { TEXT_COLOR, PRIMARY_TEXT, TEXT_MUTED } = usePlacesColours();
  const styles = useStyles();
  // Before the early return: hooks cannot sit behind a conditional.
  const [tab, setTab] = useState('timeline');
  const [selectedPeopleIds, setSelectedPeopleIds] = useState([]);
  const [groupBy, setGroupBy] = useState('year');

  // Every memory at this place, which is what the Details tab reads. The years carry
  // them; the counts alone cannot say who posted what.
  const memories = useMemo(
    () => (place?.years || []).flatMap((y) => y.memories || []),
    [place]
  );

  // A new place is a fresh question. Carrying a previous selection over would silently
  // filter somewhere the reader has just arrived.
  useEffect(() => {
    setSelectedPeopleIds([]);
    setTab('timeline');
  }, [place?.id]);

  if (!place) return null;

  const totalMemories = place.years.reduce((sum, y) => sum + y.memoryCount, 0);
  const totalVisitors = new Set(place.years.flatMap(y => y.avatars)).size;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalContainer} edges={['top']}>
        {/* Modal Header */}
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn}>
            <Ionicons name="close" size={24} color={TEXT_COLOR} />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>{place.name}</Text>
          {/* "Ask for a memory" on the place header (contracts/screens.md). */}
          <TouchableOpacity
            onPress={() => onAskForMemory?.(place)}
            style={styles.modalAskBtn}
            testID="place-ask-for-memory-button"
            accessibilityRole="button"
            accessibilityLabel="Ask for a memory"
          >
            <Ionicons name="help-circle-outline" size={22} color={PRIMARY_TEXT} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.modalContent}>
          {/* Image Carousel */}
          <ImageCarousel photos={place.photos} />

          {/* Place Info */}
          <View style={styles.placeInfo}>
            <View style={styles.placeInfoHeader}>
              <View>
                <Text style={styles.placeInfoName}>{place.name}</Text>
                <Text style={styles.placeInfoSubtitle}>{place.subtitle}</Text>
              </View>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Ionicons name="images-outline" size={18} color={PRIMARY_TEXT} />
                  <Text style={styles.statText}>{totalMemories}</Text>
                </View>
                <View style={styles.statItem}>
                  <Ionicons name="people-outline" size={18} color={PRIMARY_TEXT} />
                  <Text style={styles.statText}>{totalVisitors}</Text>
                </View>
              </View>
            </View>

            {/* Map Preview (only when we have coordinates) */}
            {place.location?.lat != null && place.location?.lng != null && (
              <PlaceMapPreview
                lat={place.location.lat}
                lng={place.location.lng}
              />
            )}

            {/* Questions about this place in general (053 T010) -- real Hub questions with no
                specific memory (`about` null): the place-header counterpart of a memory's own
                question cards. */}
            {questionsForPlace && questionsForPlace(place.id).length > 0 && (
              <View style={styles.placeQuestions}>
                <Text style={styles.sectionTitle}>Questions about this place</Text>
                {questionsForPlace(place.id).map((q) => (
                  <MemoryQuestionCard
                    key={q.id}
                    item={q}
                    variant={q.variant || 'waiting'}
                    busy={questionBusyId === q.id}
                    failed={questionFailedId === q.id}
                    onAnswer={onAnswerRealQuestion}
                    // Already put off: offering Not now a second time changes nothing (same
                    // contract RequestsScreen's own declined section already has).
                    onNotNow={q.variant === 'notNow' ? undefined : onNotNowQuestion}
                  />
                ))}
              </View>
            )}

            {/* Timeline | Details, as the web right page has. A place could only be
                read by year here, which cannot answer "what did my father post at this
                place" -- the question the Details tab exists for. */}
            <View style={styles.tabBar}>
              {[
                { id: 'timeline', label: 'Timeline', icon: 'list-outline' },
                { id: 'details', label: 'Details', icon: 'information-circle-outline' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.tab, tab === t.id && styles.tabActive]}
                  onPress={() => setTab(t.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t.id }}
                >
                  <Ionicons
                    name={t.icon}
                    size={16}
                    color={tab === t.id ? PRIMARY_TEXT : TEXT_MUTED}
                  />
                  <Text style={[styles.tabText, tab === t.id && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {tab === 'timeline' ? (
              place.years.map((yearData) => (
                <View key={yearData.year} style={styles.timelineYear}>
                  <View style={styles.timelineYearHeader}>
                    <Text style={styles.timelineYearLabel}>{yearData.year}</Text>
                    <Text style={styles.timelineMemoryCount}>
                      {yearData.memoryCount} memories
                    </Text>
                  </View>
                  <AvatarGroup avatars={yearData.avatars} maxVisible={6} />
                </View>
              ))
            ) : (
              <PlaceDetailsExplorer
                memories={memories}
                selectedPeopleIds={selectedPeopleIds}
                onSelectPeople={setSelectedPeopleIds}
                groupBy={groupBy}
                onGroupBy={setGroupBy}
                onOpenMemory={onOpenMemory}
              />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
});

/**
 * PlacesScreen component
 */


export default function PlacesScreen() {
  const { palette, look } = useLook();
  const { PRIMARY_TEXT, TEXT_MUTED } = usePlacesColours();
  const styles = useStyles();
  const navigation = useNavigation();
  const { user, accessToken } = useAuth();
  
  const [button, setButton] = useState('everyone');
  const [searchQuery, setSearchQuery] = useState('');
  // Which country / state / city headings are open. The first successful load opens the path to
  // the first place (077 US1 scenario 1, as the web's openPathTo); after that only the person
  // opens or closes them, and a refetch or refresh never reopens or closes one (FR-006).
  const [openKeys, setOpenKeys] = useState(() => new Set());
  // 082 FR-010: the addresses (places) open in Tree and Cards -- several at once, each closed by
  // its own arrow. Used only by the new styles; Classic keeps its single selected place. The
  // first address is opened once, on the first load; after that only the person changes it.
  const [openPlaceIds, setOpenPlaceIds] = useState(() => new Set());
  // 077 (FR-016): the panel's one order. 079 (FR-001): there is no per-city order any more.
  const [sort, setSort] = useState(SORTS[0]);
  const [showCredits, setShowCredits] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [showDetail, setShowDetail] = useState(false);
  
  // The memory being read, and the two-era comparison opened from it.
  const [detailMemory, setDetailMemory] = useState(null);
  const [showThenNow, setShowThenNow] = useState(false);

  // New state for YearMemoriesModal
  const [showYearMemories, setShowYearMemories] = useState(false);
  const [selectedYear, setSelectedYear] = useState(null);

  // 053 T005: "Ask for a memory" -- the real person-picker. `askTarget` is `{ place, memory? }`
  // when open, null otherwise; `memory` is only set when asking about one memory (`onAsk`),
  // unset when asked from the place header (`onAskForMemory`).
  const [askTarget, setAskTarget] = useState(null);

  // 053 T010: the Hub's own pending questions, read once here and filtered per place/memory for
  // every card and modal below -- its own fetch, its own failure, independent of `places` above.
  //
  // Review fix (whole-branch review, Important 2): both filters below used to read
  // `hubQuestions.pending` alone, so a question the viewer put off ("Not now") simply vanished
  // from the place/memory view the moment `sayNotNow` moved it out of `pending` -- US2 Scenario 4
  // requires it to stay "on the place", under Not now, the same way `RequestsScreen` already
  // keeps it under its own Not now heading. Each is now `pending` plus `hubQuestions.notNow`,
  // the latter tagged `variant: 'notNow'` so `MemoryQuestionCard` draws the plain label instead
  // of a (pointless, already-answered-by-declining) second Not now button, while Answer still
  // works -- nothing in the contract or the backend stops answering a question later.
  const hubQuestions = useMemoryQuestionsSummary(accessToken);
  const questionsForMemory = useCallback(
    (entryId) => (entryId
      ? [
          ...hubQuestions.pending.filter((q) => q.about?.entryId === entryId),
          ...hubQuestions.notNow
            .filter((q) => q.about?.entryId === entryId)
            .map((q) => ({ ...q, variant: 'notNow' })),
        ]
      : []),
    [hubQuestions.pending, hubQuestions.notNow],
  );
  const questionsForPlace = useCallback(
    (placeId) => (placeId
      ? [
          ...hubQuestions.pending.filter((q) => q.placeId === placeId && !q.about),
          ...hubQuestions.notNow
            .filter((q) => q.placeId === placeId && !q.about)
            .map((q) => ({ ...q, variant: 'notNow' })),
        ]
      : []),
    [hubQuestions.pending, hubQuestions.notNow],
  );
  // Answer (053 T011 fix): opens PlaceMemoryScreen locked to the asker, same as every other
  // place a Hub question's Answer button renders (RequestsScreen's "For you"/"Declined", the
  // Home note) -- this screen's own copy of that wiring was left a stub when those were fixed.
  const handleAnswerRealQuestion = useCallback((item) => {
    navigation.navigate('PlaceMemory', memoryAnswerParams(item));
  }, [navigation]);
  const handleNotNowQuestion = useCallback((item) => hubQuestions.sayNotNow(item), [hubQuestions]);

  // Live places from the Hub API (no mock fallback)
  const [places, setPlaces] = useState([]);
  // 077: the approved place pictures that came with the list (FR-021: no request while browsing).
  const [pictures, setPictures] = useState([]);
  const [isLoadingPlaces, setIsLoadingPlaces] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // A failed request used to be swallowed into an empty list, so "the request
  // died" and "you have no places" looked identical on screen -- untriageable
  // without attaching a debugger. Keep the reason and show it.
  const [loadError, setLoadError] = useState(null);

  // 082: the account's Places style. Only ever read from the service's cache for THIS account
  // (a late or other-account answer is discarded there and never reaches the screen).
  const ownerUserId = user?.id;
  const [placesStyleId, setPlacesStyleId] = useState(() =>
    ScreenStylesService.getCachedPlacesStyle(ownerUserId));
  useEffect(() => {
    let alive = true;
    const sync = () => { if (alive) setPlacesStyleId(ScreenStylesService.getCachedPlacesStyle(ownerUserId)); };
    sync();
    const unsubscribe = ScreenStylesService.addListener(sync);
    // After an app restart the style is on disk, not in memory yet.
    ScreenStylesService.loadCached().then(sync, () => {});
    return () => { alive = false; unsubscribe(); };
  }, [ownerUserId]);
  // Ask the server whenever Places gains focus, so a style chosen on another device shows up.
  useFocusEffect(
    useCallback(() => {
      if (!ownerUserId) return;
      ScreenStylesService.fetchPlacesStyle(ownerUserId).catch(() => {});
    }, [ownerUserId]),
  );
  const StyleList = getPlacesStyle(placesStyleId).List;

  const mountedRef = useRef(true);
  const hasLoadedRef = useRef(false);
  // Orders overlapping loads (refocus + pull-to-refresh): only the latest request's answer counts.
  const loadSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  /**
   * Fetch the places list.
   *
   * @param {object} [opts]
   * @param {boolean} [opts.showSpinner] - full-screen spinner (first load only);
   *   refreshes keep the existing list on screen so it does not flash empty.
   */
  const loadPlaces = useCallback(async ({ showSpinner = false } = {}) => {
    const seq = ++loadSeqRef.current;
    if (showSpinner) setIsLoadingPlaces(true);
    try {
      // loadError is not cleared here: after an "unavailable" answer the message must stay
      // while the next request is pending, never fall through to "No places yet" (FR-019).
      const { places: data, pictures: pics } = await getPlacesWithPictures();
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setLoadError(null);
      setPlaces(data);
      setPictures(pics || []);
      // Forget headings that no longer exist, against the full Everyone tree with no
      // search, so a search never makes the viewer lose what they had open (R6).
      const everyone = buildPlacesTree(data, { button: 'everyone' });
      const firstLoad = !hasLoadedRef.current;
      setOpenKeys((prev) => {
        const kept = pruneOpenKeys(prev, everyone);
        // Only on the first load: a group the person closed later is never reopened.
        return firstLoad ? new Set([...kept, ...firstPlacePath(everyone)]) : kept;
      });
      // 082 FR-010: on the first load, the first address is open (as Classic opens its path).
      if (firstLoad) {
        const firstId = firstPlaceId(everyone);
        if (firstId) setOpenPlaceIds((prev) => new Set([...prev, firstId]));
      }
      hasLoadedRef.current = true;
    } catch (err) {
      console.warn('[PlacesScreen] Failed to load places:', err?.status, err?.code, err?.message);
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      if (err?.code === 'CONNECTIONS_UNAVAILABLE') {
        // Sharing fails closed (FR-019): when the viewer's family and friends cannot be
        // determined, never keep a list that may be partial or stale -- clear it, on a
        // refresh as much as on a first load.
        setPlaces([]);
        setPictures([]);
        setLoadError({ unavailable: true });
        return;
      }
      // Keep whatever was already on screen: a failed refresh should not wipe a
      // list the user was reading.
      if (!hasLoadedRef.current) setPlaces([]);
      setLoadError({
        message: err?.message || 'Could not load places',
        status: err?.status,
        code: err?.code,
      });
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) {
        setIsLoadingPlaces(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  // Refetch whenever the tab regains focus. In a tab navigator the screen stays
  // mounted after its first visit, so a mount-only fetch froze the list for the
  // life of the app process -- entries added elsewhere (or by family) never
  // appeared until a full restart, while the web app picked them up on every
  // page load. That divergence is what made mobile look like it was losing data.
  useFocusEffect(
    useCallback(() => {
      loadPlaces({ showSpinner: !hasLoadedRef.current });
    }, [loadPlaces]),
  );

  const retryLoadPlaces = useCallback(
    () => loadPlaces({ showSpinner: true }),
    [loadPlaces],
  );

  const handlePullToRefresh = useCallback(() => {
    setIsRefreshing(true);
    loadPlaces({ showSpinner: false });
  }, [loadPlaces]);

  // The tree: country > state > city > place (FR-001). The button only re-counts the loaded places
  // (FR-014); 077 adds the pictures and the orders, still from what is already loaded.
  const tree = useMemo(
    () => buildPlacesTree(places, { button, search: searchQuery, pictures, sort }),
    [places, button, searchQuery, pictures, sort],
  );
  const searching = searchQuery.trim().length > 0;
  const rows = useMemo(
    () => visibleRows(tree, openKeys, { searching }),
    [tree, openKeys, searching],
  );
  // 082 US4: Cards also draws the state and city pictures, so it also credits them.
  const credits = useMemo(
    () => (placesStyleId === 'cards' ? cardsCredits(rows, shownCredits(rows)) : shownCredits(rows)),
    [rows, placesStyleId],
  );
  // 079 FR-003: an open city's own places gathered into one tray row each.
  const drawnRows = useMemo(() => groupPlaceRuns(rows), [rows]);

  // While search text is present the tree is shown opened to the matches and
  // heading taps do nothing, so the viewer's own openKeys are never touched (FR-017).
  const toggleGroup = useCallback((key) => {
    if (searching) return;
    setOpenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, [searching]);

  // 082: the arrow on one address opens or closes just that one.
  const onTogglePlaceOpen = useCallback((placeId) => {
    setOpenPlaceIds((prev) => {
      const next = new Set(prev);
      if (next.has(placeId)) next.delete(placeId);
      else next.add(placeId);
      return next;
    });
  }, []);

  const handleAvatarPress = useCallback(() => {
    navigation.navigate('Profile');
  }, [navigation]);

  // Fetch the full detail (photos, coordinates, per-year memories) for a place
  // and merge it into the selected place so both modals show live data.
  const enrichSelectedPlace = useCallback(async (place) => {
    try {
      const detail = await getPlace(place.id);
      setSelectedPlace((current) =>
        current?.id === place.id ? { ...place, ...detail } : current
      );
    } catch (err) {
      console.warn('Failed to load place detail:', err?.message);
    }
  }, []);

  const handlePlacePress = useCallback((place) => {
    setSelectedPlace(place);
    setShowDetail(true);
    enrichSelectedPlace(place);
  }, [enrichSelectedPlace]);

  const handleYearPress = useCallback((place, year) => {
    setSelectedPlace(place);
    // The new styles pass the year row; Classic passes the number.
    setSelectedYear(typeof year === 'object' && year ? year.year : year);
    setShowYearMemories(true);
    enrichSelectedPlace(place);
  }, [enrichSelectedPlace]);

  const handleCloseDetail = useCallback(() => {
    setShowDetail(false);
  }, []);

  const handleCloseYearMemories = useCallback(() => {
    setShowYearMemories(false);
    setSelectedYear(null);
  }, []);

  // Opening a memory used to be a console.log, which is why MemoryDetailModal -- and the
  // three actions on it -- had never appeared on a screen despite being written.
  //
  // Only `PlaceDetailModal`'s own `onOpenMemory` reaches this any more (review fix, Important
  // 1): `YearMemoriesModal` used to also call a parent-supplied `onMemoryPress` on the same tap,
  // mounting this screen's `MemoryDetailModal` a second time behind its own -- `YearMemoriesModal`
  // now manages its own reader (and its own Then & Now) entirely on its internal view stack.
  const handleMemoryPress = useCallback((memory) => {
    setDetailMemory(memory);
  }, []);

  /** Every memory at this place, across all years — what Then & Now compares. */
  const placeMemories = useMemo(() => {
    const years = selectedPlace?.years || [];
    return years.flatMap((y) => y.memories || []);
  }, [selectedPlace]);

  const thenNowPair = useMemo(() => pickThenNow(placeMemories), [placeMemories]);

  // 053 T015: "I was here too" (the year modal's banner) used to be a fake Alert with two
  // buttons that only `console.log`'d. It now opens the real screen, preset to this place and
  // year (research R5).
  const handleAddMemory = useCallback((place, year) => {
    navigation.navigate('PlaceMemory', { place, year });
  }, [navigation]);

  const handleStartInterview = useCallback((memory) => {
    // Navigate to interview mode with the person
    navigation.navigate('InterviewMode', {
      person: memory.author,
      place: selectedPlace,
      memory: memory,
    });
  }, [navigation, selectedPlace]);

  // 053 T005: `onAsk` used to open the fake share sheet (invented recipients, no real send).
  // It now opens the real "Who should we ask?" picker, about this one memory.
  const handleAskAboutMemory = useCallback((memory) => {
    setAskTarget({ place: selectedPlace, memory });
  }, [selectedPlace]);

  // "Ask for a memory" from the place header -- no memory in particular.
  const handleAskForMemory = useCallback((place) => {
    setAskTarget({ place: place || selectedPlace, memory: null });
  }, [selectedPlace]);

  const closeAsk = useCallback(() => setAskTarget(null), []);

  // 053 T024 (US3 scenario 8): after the Hub confirms a recorded story is gone, reload the
  // place so the grid/feed and Then & Now stop showing it. Both MemoryDetailModal call sites
  // (this screen's own, and the one YearMemoriesModal renders over the same `place`) share
  // this handler, since both read memories off `selectedPlace`.
  const handleMemoryDeleted = useCallback(() => {
    if (selectedPlace) enrichSelectedPlace(selectedPlace);
  }, [selectedPlace, enrichSelectedPlace]);

  // FR-022: the credits for the Wikimedia pictures on screen (every style).
  const openCredits = useCallback(() => setShowCredits(true), []);
  const creditsLink = (
    <TouchableOpacity
      testID="places-credits-link"
      style={styles.creditsLink}
      onPress={openCredits}
      accessibilityRole="link"
    >
      <Text style={styles.creditsLinkText}>Place pictures: credits</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* 082 FR-015: the one-line top -- switch, search, sort menu, avatar */}
      <PlacesTop
        user={user}
        button={button}
        onButtonChange={setButton}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        sort={sort}
        onSortChange={setSort}
        onAvatarPress={handleAvatarPress}
      />

      {/* Places List */}
      <ViewportScrollView 
        style={styles.placesList}
        contentContainerStyle={styles.placesListContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handlePullToRefresh}
            tintColor={PRIMARY_TEXT}
            colors={[PRIMARY_TEXT]}
          />
        }
      >
        {isLoadingPlaces ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={PRIMARY_TEXT} />
          </View>
        ) : loadError?.unavailable ? (
          <View style={styles.emptyState}>
            <Ionicons name="cloud-offline-outline" size={48} color={palette.danger} />
            <Text style={styles.emptyStateText}>Couldn't load your places</Text>
            <Text style={styles.emptyStateSubtext}>We couldn't check who your family and friends are right now.</Text>
            <TouchableOpacity style={styles.retryButton} onPress={retryLoadPlaces}>
              <Ionicons name="refresh" size={18} color={palette.onPrimary} />
              <Text style={styles.retryButtonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : rows.length > 0 && StyleList ? (
          // 082: a registered style draws the list; loading, error and empty states stay here.
          <>
            <StyleList
              tree={tree}
              rows={rows}
              drawnRows={drawnRows}
              openKeys={openKeys}
              onToggleGroup={toggleGroup}
              searching={searching}
              openPlaceIds={openPlaceIds}
              onTogglePlaceOpen={onTogglePlaceOpen}
              onPlacePress={handlePlacePress}
              onYearPress={handleYearPress}
              selectedPlaceId={selectedPlace?.id ?? null}
              pictures={pictures}
              credits={credits}
              onShowCredits={openCredits}
              viewer={user}
              themeName={look}
              button={button}
            />
            {creditsLink}
          </>
        ) : rows.length > 0 ? (
          <>
            {drawnRows.map((row) => {
              // Only open branches are drawn (FR-025); a card's photos load as it scrolls in.
              const card = (place, inset) => (
                <ViewportTile key={place.key}>
                  <PlaceCard
                    node={place.node}
                    inset={inset}
                    isSelected={selectedPlace?.id === place.node.place.id}
                    onPress={handlePlacePress}
                    onYearPress={handleYearPress}
                  />
                </ViewportTile>
              );
              // A place directly under a state, a country or a tail group: flat, indented as
              // that group's children, in no tray (079 FR-003).
              if (row.kind === 'place') return card(row, Math.min(row.depth, 2) * 10);
              if (row.kind === 'tray') {
                // 079 FR-003: an open city's own places sit together in one soft tray, indented
                // as its children; the cards in it are not indented again.
                return (
                  <PlaceTray
                    key={row.key}
                    testID={`places-tray-${row.parentKey}`}
                    inset={Math.min(row.depth, 2) * 10}
                  >
                    {row.places.map((place) => card(place, 0))}
                  </PlaceTray>
                );
              }
              const expanded = searching || openKeys.has(row.key);
              // 079 (FR-001): an open city's places follow its row directly -- no "Places in"
              // heading and no sort of its own.
              return (
                <PlaceGroupHeader
                  key={row.key}
                  testID={`places-group-${row.key}`}
                  name={row.node.name}
                  countryCode={row.node.countryCode}
                  count={row.node.count}
                  level={row.node.level}
                  type={row.node.type}
                  pictures={row.node.pictures}
                  placeCount={row.node.placeCount}
                  cityCount={row.node.cityCount}
                  expanded={expanded}
                  onPress={searching ? undefined : () => toggleGroup(row.key)}
                />
              );
            })}
            {creditsLink}
          </>
        ) : loadError ? (
          <View style={styles.emptyState}>
            <Ionicons name="cloud-offline-outline" size={48} color={palette.danger} />
            <Text style={styles.emptyStateText}>Couldn't load places</Text>
            <Text style={styles.emptyStateSubtext}>{loadError.message}</Text>
            {(loadError.status || loadError.code) && (
              <Text style={styles.errorDetail}>
                {[loadError.status, loadError.code].filter(Boolean).join(' · ')}
              </Text>
            )}
            <TouchableOpacity style={styles.retryButton} onPress={retryLoadPlaces}>
              <Ionicons name="refresh" size={18} color={palette.onPrimary} />
              <Text style={styles.retryButtonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="location-outline" size={48} color={TEXT_MUTED} />
            {/* A search with no match is not an empty account (US4 scenario 3, FR-015): the web's words. */}
            <Text style={styles.emptyStateText}>{searching ? 'Nothing matches your search' : 'No places yet'}</Text>
            <Text style={styles.emptyStateSubtext}>
              {searching
                ? 'Try a different search'
                : // Places are derived server-side from entries that carry
                  // coordinates, so an entry saved without a location never
                  // produces one. Say that instead of "no places found".
                  'Places appear once your memories have a location. Tag a location when you save an entry.'}
            </Text>
          </View>
        )}
      </ViewportScrollView>

      {/* Place Detail Modal */}
      <PlaceDetailModal
        place={selectedPlace}
        visible={showDetail}
        onClose={handleCloseDetail}
        onOpenMemory={handleMemoryPress}
        onAskForMemory={handleAskForMemory}
        questionsForPlace={questionsForPlace}
        onAnswerRealQuestion={handleAnswerRealQuestion}
        onNotNowQuestion={handleNotNowQuestion}
        questionBusyId={hubQuestions.busyId}
        questionFailedId={hubQuestions.failedId}
      />

      {/* Year Memories Modal */}
      <YearMemoriesModal
        visible={showYearMemories}
        place={selectedPlace}
        year={selectedYear}
        onClose={handleCloseYearMemories}
        onAddMemory={handleAddMemory}
        onStartInterview={handleStartInterview}
        questionsForMemory={questionsForMemory}
        onAnswerRealQuestion={handleAnswerRealQuestion}
        onNotNowQuestion={handleNotNowQuestion}
        questionBusyId={hubQuestions.busyId}
        questionFailedId={hubQuestions.failedId}
        onDeleted={handleMemoryDeleted}
      />

      {/* Reading one memory, with the three actions on it. Hidden while the Ask overlay is
          open (053 T005) -- both are full-screen inline overlays at this same zIndex, and
          only one is ever the one the viewer asked for. */}
      {detailMemory && !showThenNow && !askTarget && (
        <MemoryDetailModal
          memory={detailMemory}
          place={selectedPlace}
          placeMemories={placeMemories}
          onClose={() => setDetailMemory(null)}
          onAsk={handleAskAboutMemory}
          onStartInterview={(memory) => {
            setDetailMemory(null);
            handleStartInterview(memory);
          }}
          onThenNow={() => setShowThenNow(true)}
          questions={questionsForMemory(detailMemory.entryId || detailMemory.id)}
          onAnswerRealQuestion={handleAnswerRealQuestion}
          onNotNowQuestion={handleNotNowQuestion}
          questionBusyId={hubQuestions.busyId}
          questionFailedId={hubQuestions.failedId}
          onDeleted={handleMemoryDeleted}
        />
      )}

      {/* Then & Now. The component has existed the whole time and was imported by
          nothing, so this comparison had never once been rendered. */}
      {showThenNow && thenNowPair && (
        <ThenNowComparison
          thenMemory={thenNowPair.then}
          nowMemory={thenNowPair.now}
          placeName={selectedPlace?.name}
          onClose={() => setShowThenNow(false)}
        />
      )}

      {/* "Ask for a memory" -- the real person-picker (053 T005). Replaces the old fake
          share sheet, which invented its recipients and never sent anything (FR-012). */}
      {askTarget && (
        <MemoryRequestCard
          visible
          place={askTarget.place}
          memory={askTarget.memory}
          onClose={closeAsk}
        />
      )}

      {/* 077 FR-022: who made each Wikimedia picture on screen, its licence and its source page. */}
      <Modal visible={showCredits} transparent animationType="fade" onRequestClose={() => setShowCredits(false)}>
        <View style={styles.creditsBackdrop}>
          <View testID="places-credits" style={styles.creditsPanel}>
            <View style={styles.creditsHeader}>
              <Text style={styles.creditsTitle}>Place pictures</Text>
              <TouchableOpacity
                testID="places-credits-close"
                onPress={() => setShowCredits(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.creditsList}>
              {credits.length === 0 ? (
                <Text style={styles.creditsEmpty}>No Wikimedia pictures are shown right now.</Text>
              ) : (
                credits.map((c, i) => (
                  <View key={c.sourceUrl} style={styles.creditRow}>
                    <Text style={styles.creditCreator}>{c.creator || 'Unknown creator'}</Text>
                    {/* CC BY / BY-SA ask for a link to the licence: the name links to it when the URL is a web address. */}
                    {c.licenseName && WEB_URL.test(String(c.licenseUrl || '')) ? (
                      <TouchableOpacity
                        testID={`places-credit-licence-${i}`}
                        onPress={() => Linking.openURL(c.licenseUrl).catch(() => {})}
                        accessibilityRole="link"
                      >
                        <Text style={[styles.creditLicence, styles.creditLicenceLink]}>{c.licenseName}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.creditLicence}>{c.licenseName || 'Licence not recorded'}</Text>
                    )}
                    <TouchableOpacity
                      testID={`places-credit-source-${i}`}
                      onPress={() => Linking.openURL(c.sourceUrl).catch(() => {})}
                      accessibilityRole="link"
                    >
                      <Text style={styles.creditSource}>Source page</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => {
  const { PRIMARY_COLOR, PRIMARY_TEXT, SURFACE_COLOR, TEXT_COLOR, TEXT_MUTED, BORDER_COLOR, BACKGROUND_COLOR } = placesColours(p);
  return {
  container: {
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
  },

  // 082: the one-line top (56 high, controls at least 44 by 44).
  top: {
    backgroundColor: SURFACE_COLOR,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
    zIndex: 10,
  },
  topLine: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 2,
  },
  topSwitch: { flex: 1, marginRight: 4 },
  topButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: PRIMARY_COLOR,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.fillGreyOnPanel,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: TEXT_COLOR,
  },
  sortBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sortMenu: {
    position: 'absolute',
    right: 16,
    minWidth: 190,
    backgroundColor: SURFACE_COLOR,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    paddingVertical: 4,
    elevation: 6,
  },
  sortOption: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
  },
  sortOptionText: { fontSize: 14, color: TEXT_COLOR },
  sortOptionTextCurrent: { fontWeight: '700' },

  // Places List
  placesList: {
    flex: 1,
  },
  placesListContent: {
    padding: 16,
    gap: 12,
  },

  // Avatar Group
  avatarGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  miniAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: p.surfaceEdge,
  },
  avatarExtra: {
    backgroundColor: p.lineGrey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarExtraText: {
    fontSize: 10,
    fontWeight: '600',
    color: TEXT_MUTED,
  },

  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_COLOR,
    marginTop: 12,
  },
  emptyStateSubtext: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 24,
  },

  // Surfaces the HTTP status / error code so a failure is triageable from a
  // screenshot rather than needing a debugger attached.
  errorDetail: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },

  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: PRIMARY_COLOR,
  },

  retryButtonText: {
    color: p.onPrimary,
    fontSize: 14,
    fontWeight: '600',
  },

  // Modal
  modalContainer: {
    flex: 1,
    backgroundColor: BACKGROUND_COLOR,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: SURFACE_COLOR,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalAskBtn: {
    padding: 4,
    width: 40,
    alignItems: 'flex-end',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: TEXT_COLOR,
  },
  modalContent: {
    flex: 1,
  },

  // Image Carousel
  carouselContainer: {
    position: 'relative',
  },
  carouselImage: {
    width: SCREEN_WIDTH - 32,
    height: 200,
    marginHorizontal: 16,
    borderRadius: 12,
  },
  paginationDots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: BORDER_COLOR,
  },
  dotActive: {
    backgroundColor: PRIMARY_COLOR,
    width: 18,
  },

  // Place Info
  placeInfo: {
    padding: 16,
  },
  placeInfoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  placeInfoName: {
    fontSize: 22,
    fontWeight: '700',
    color: TEXT_COLOR,
  },
  placeInfoSubtitle: {
    fontSize: 14,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: p.placesTint,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  statText: {
    fontSize: 13,
    fontWeight: '600',
    color: PRIMARY_TEXT,
  },

  // Map Preview
  mapPreview: {
    backgroundColor: p.fillGreyOnPanel,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  mapPreviewText: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 8,
  },

  // Timeline
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
    backgroundColor: SURFACE_COLOR,
  },
  tabActive: {
    borderColor: PRIMARY_COLOR,
    backgroundColor: p.primaryTintSoft,
  },
  tabText: { fontSize: 13, fontWeight: '600', color: TEXT_MUTED },
  tabTextActive: { color: PRIMARY_TEXT },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: TEXT_COLOR,
    marginBottom: 12,
  },
  // Place-level real Hub questions (053 T010).
  placeQuestions: {
    marginBottom: 16,
  },
  timelineYear: {
    backgroundColor: SURFACE_COLOR,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER_COLOR,
  },
  timelineYearHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  timelineYearLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: PRIMARY_TEXT,
  },
  timelineMemoryCount: {
    fontSize: 12,
    color: TEXT_MUTED,
  },

  // 077: the picture credits.
  creditsLink: {
    alignSelf: 'center',
    paddingVertical: 8,
  },
  creditsLinkText: {
    fontSize: 11,
    color: TEXT_MUTED,
    textDecorationLine: 'underline',
  },
  creditsBackdrop: {
    flex: 1,
    backgroundColor: p.overlay,
    justifyContent: 'center',
    padding: 24,
  },
  creditsPanel: {
    backgroundColor: SURFACE_COLOR,
    borderRadius: 14,
    padding: 16,
    maxHeight: '80%',
  },
  creditsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  creditsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: TEXT_COLOR,
  },
  creditsList: {
    flexGrow: 0,
  },
  creditsEmpty: {
    fontSize: 13,
    color: TEXT_MUTED,
    paddingVertical: 8,
  },
  creditRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BORDER_COLOR,
  },
  creditCreator: {
    fontSize: 14,
    fontWeight: '600',
    color: TEXT_COLOR,
  },
  creditLicence: {
    fontSize: 12,
    color: TEXT_MUTED,
    marginTop: 2,
  },
  creditLicenceLink: {
    color: PRIMARY_TEXT,
    textDecorationLine: 'underline',
  },
  creditSource: {
    fontSize: 12,
    color: PRIMARY_TEXT,
    marginTop: 4,
  },
  };
});
