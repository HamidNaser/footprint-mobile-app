/**
 * 086 T014 (FR-017 to FR-019, FR-034, FR-036, FR-040, FR-044; US2-2 to US2-4; data-model *State*,
 * *Grid*): what the Filter panel holds while it is tall for Choose people.
 *
 * Back arrow (to the options panel, `onBack`), title "Choose people", "Clear" while the working copy
 * has anyone, a scrolling grid four across of `usePeopleSummaries` (46px face, picture or initials
 * through the frame's `InitialsCircle`; a 3px strong ring and a 17px ✓ disc at lower right when
 * chosen; first name 10px; memory count 11px muted; 12px row / 4px column gaps), then "Up to 50
 * people" after a 51st tap, and the bottom button (`showButtonText`) that hands the working copy to
 * `onApply(ids, namesById)`: T015 adds the names the grid shows for those of them in it (first
 * names, "Sam L." when shared), so the tag above the list never reads "Unknown". Someone chosen who
 * is not in the grid, or a grid not yet ready, gives no name for them.
 *
 * **Working copy.** Starts as `chosen` each time the panel opens (this component mounts then); taps
 * and Clear change only it. Only the bottom button hands it back, so every other close (back arrow,
 * dim, Android Back: the panel's own) keeps the previous choice.
 *
 * **Who is in the grid.** The connections (`getConnections`, as `useHomeBook` reads them) are read
 * when the panel opens, then the summaries for `family ∪ friends ∪ past` without the reader. Loading
 * either: a spinner. Either failing: an error with Try again, never a partial grid (fails closed).
 * The grid's hook mounts only once the connections are known, so it never shows the empty answer
 * it gives for "no lists".
 *
 * Colours: `useFrameColours()` inline; white on strong = `palette.onPrimary`.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../context/AuthContext';
import { getConnections } from '../../services/HomeService';
import { useLook } from '../../theme/LookProvider';
import { InitialsCircle } from '../frame/InitialsCircle';
import { useFrameColours } from '../frame/useFrameColours';
import { showButtonText, toggleChosen } from './filterModel';
import { usePeopleSummaries } from './usePeopleSummaries';
import {
  HOME_BACK, HOME_CHOOSE_PEOPLE, HOME_CHOOSE_PEOPLE_ERROR, HOME_CLEAR, HOME_PEOPLE_LIMIT, HOME_TRY_AGAIN,
  homeFaceLabel,
} from './wording';

const FACE = 46;
const RING = 3;
const CHECK = 17;
const HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

const layout = {
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingBottom: 6 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 13, fontWeight: '600' },
  clear: { minWidth: 44, minHeight: 44, paddingHorizontal: 6, alignItems: 'flex-end', justifyContent: 'center' },
  clearText: { fontSize: 12.5, fontWeight: '600' },
  body: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, paddingBottom: 12 },
  cell: { width: '25%', paddingHorizontal: 2 },
  face: { minHeight: 44, alignItems: 'center' },
  ring: {
    width: FACE + RING * 2, height: FACE + RING * 2, borderRadius: (FACE + RING * 2) / 2, borderWidth: RING,
    alignItems: 'center', justifyContent: 'center',
  },
  check: {
    position: 'absolute', right: 0, bottom: 0, width: CHECK, height: CHECK, borderRadius: CHECK / 2,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
  },
  checkText: { fontSize: 10, fontWeight: '700', lineHeight: 12 },
  name: { fontSize: 10, marginTop: 3, textAlign: 'center' },
  count: { fontSize: 11, opacity: 0.65, textAlign: 'center' },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  failure: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 16, gap: 10 },
  failureText: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  retry: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 18, borderRadius: 19, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  retryText: { fontSize: 12.5, fontWeight: '600' },
  limit: { fontSize: 12, textAlign: 'center', paddingVertical: 6 },
  show: { minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  showText: { fontSize: 13.5, fontWeight: '700' },
};

/** The connections, read once when the panel opens: `{status, lists, retry}`. */
function useConnectionLists() {
  const { accessToken } = useAuth();
  const tokenRef = useRef(accessToken);
  tokenRef.current = accessToken;
  const [state, setState] = useState({ status: 'loading', lists: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading', lists: null });
    getConnections(tokenRef.current)
      .then((lists) => { if (live) setState({ status: 'ready', lists }); })
      .catch(() => { if (live) setState({ status: 'error', lists: null }); });
    return () => { live = false; };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}

function Spinner({ colours }) {
  return (
    <View style={layout.centred} testID="choose-loading">
      <ActivityIndicator size="large" color={colours.strong} />
    </View>
  );
}

function Failure({ colours, onRetry }) {
  return (
    <View style={layout.failure} testID="choose-error">
      <Text style={[layout.failureText, { color: colours.text }]}>{HOME_CHOOSE_PEOPLE_ERROR}</Text>
      <Pressable
        testID="choose-retry"
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={HOME_TRY_AGAIN}
        style={[layout.retry, { borderColor: colours.line, backgroundColor: colours.card[0] }]}
      >
        <Text style={[layout.retryText, { color: colours.text }]}>{HOME_TRY_AGAIN}</Text>
      </Pressable>
    </View>
  );
}

/** The grid itself, once the connections are known. */
function PeopleGrid({ lists, working, onToggle, onPeople }) {
  const { palette } = useLook();
  const { page, panel: colours, transparent } = useFrameColours();
  const { status, people, retry } = usePeopleSummaries(lists);
  useEffect(() => {
    if (status === 'ready') onPeople(people);
  }, [status, people, onPeople]);

  if (status === 'error') return <Failure colours={colours} onRetry={retry} />;
  if (status !== 'ready') return <Spinner colours={colours} />;

  const picked = new Set(working);
  return (
    <ScrollView style={layout.body}>
      <View testID="choose-grid" style={layout.grid}>
        {people.map((p) => {
          const isChosen = picked.has(p.id);
          return (
            <View key={p.id} testID={`choose-cell-${p.id}`} style={layout.cell}>
              <Pressable
                testID={`choose-face-${p.id}`}
                onPress={() => onToggle(p.id)}
                accessibilityRole="button"
                accessibilityLabel={homeFaceLabel(p.name, isChosen)}
                accessibilityState={{ selected: isChosen }}
                style={layout.face}
              >
                <View
                  testID={`choose-ring-${p.id}`}
                  style={[layout.ring, { borderColor: isChosen ? colours.strong : transparent }]}
                >
                  <InitialsCircle name={p.name} uri={p.avatarUrl} size={FACE} />
                  {isChosen ? (
                    <View
                      testID={`choose-check-${p.id}`}
                      style={[layout.check, { backgroundColor: colours.strong, borderColor: page }]}
                    >
                      <Text style={[layout.checkText, { color: palette.onPrimary }]}>✓</Text>
                    </View>
                  ) : null}
                </View>
                <Text testID={`choose-name-${p.id}`} numberOfLines={1} style={[layout.name, { color: colours.text }]}>
                  {p.label}
                </Text>
                <Text testID={`choose-count-${p.id}`} style={[layout.count, { color: colours.text }]}>
                  {p.count}
                </Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function ChoosePeople({ chosen, onApply, onBack }) {
  const { palette } = useLook();
  const { panel: colours } = useFrameColours();
  const connections = useConnectionLists();
  const [working, setWorking] = useState(() => [...(chosen ?? [])]);
  const [limitReached, setLimitReached] = useState(false);
  /** id -> the name the grid shows, once the grid is ready. */
  const labels = useRef({});
  const rememberPeople = useCallback((people) => {
    labels.current = Object.fromEntries((people ?? []).map((p) => [p.id, p.label]));
  }, []);
  const apply = () => {
    const names = {};
    working.forEach((id) => { if (labels.current[id]) names[id] = labels.current[id]; });
    onApply(working, names);
  };

  const toggle = useCallback((id) => {
    const next = toggleChosen(working, id);
    setWorking(next.chosen);
    setLimitReached(next.limitReached);
    if (next.limitReached) AccessibilityInfo.announceForAccessibility?.(HOME_PEOPLE_LIMIT);
  }, [working]);
  const clear = useCallback(() => {
    setWorking([]);
    setLimitReached(false);
  }, []);

  let body;
  if (connections.status === 'error') body = <Failure colours={colours} onRetry={connections.retry} />;
  else if (connections.status !== 'ready') body = <Spinner colours={colours} />;
  else body = <PeopleGrid lists={connections.lists} working={working} onToggle={toggle} onPeople={rememberPeople} />;

  return (
    <View testID="choose-people" style={layout.root}>
      <View style={layout.header}>
        <Pressable
          testID="choose-back"
          onPress={onBack}
          hitSlop={HIT_SLOP}
          accessibilityRole="button"
          accessibilityLabel={HOME_BACK}
          style={layout.iconButton}
        >
          <Ionicons name="arrow-back" size={20} color={colours.text} />
        </Pressable>
        <Text testID="choose-title" accessibilityRole="header" style={[layout.title, { color: colours.text }]}>
          {HOME_CHOOSE_PEOPLE}
        </Text>
        {working.length > 0 ? (
          <Pressable
            testID="choose-clear"
            onPress={clear}
            accessibilityRole="button"
            accessibilityLabel={HOME_CLEAR}
            style={layout.clear}
          >
            <Text style={[layout.clearText, { color: colours.text }]}>{HOME_CLEAR}</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={layout.body}>{body}</View>
      {limitReached ? (
        <Text testID="choose-limit" accessibilityLiveRegion="polite" style={[layout.limit, { color: colours.text }]}>
          {HOME_PEOPLE_LIMIT}
        </Text>
      ) : null}
      <Pressable
        testID="choose-show"
        onPress={apply}
        accessibilityRole="button"
        accessibilityLabel={showButtonText(working.length)}
        style={[layout.show, { backgroundColor: colours.strong }]}
      >
        <Text testID="choose-show-text" style={[layout.showText, { color: palette.onPrimary }]}>
          {showButtonText(working.length)}
        </Text>
      </Pressable>
    </View>
  );
}

export default ChoosePeople;
