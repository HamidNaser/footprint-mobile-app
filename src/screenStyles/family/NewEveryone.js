/**
 * 088 T015: the New Everyone tab (FR-021, FR-022), drawn from `FamilyScreen`'s `model`.
 *
 * Your own family: rows are read here by `useEveryoneRows` with Classic's inputs, so they are read
 * only while Everyone shows and New makes the same requests as Classic. "Close family · N" and
 * "Other family · N" (sentence case headings), each group one surface: circle, name ("you"),
 * "Relationship · N shared with you" (present parts only), today's note, the offer link to
 * `FamilyOffer`, today's star and three dots (only with a tree box), and the chevron. Someone
 * else's family: the same rows with "Born Y · location" in one surface (126 T010), no star or dots on yourself.
 * Taps are the screen's own handlers, so the books open with Classic's params.
 * 126 T005: each group is one `GroupSurface` (card fill, 1pt line border, radius 12, clipped, no
 * shadow) with hairline dividers inset 12 between people only; no card per row. Headings are
 * sentence case 15/20 semibold. Rows take `useEveryoneSizes()` (plan B2), names and details wrap and
 * are never cut, and the trailing band drops below the identity block when the name column would be
 * under its minimum (R4; 126 final fix 7: the same row width on both platforms, scaled by the text
 * size). The offer line sits on its own line, 14/19 semibold accent, in its own touch area.
 * 126 T006: no count line above the groups; the total ("N people") is reported through `onTotal`
 * for the toolbar's note (FR-003), and null while loading, failed or empty.
 * 126 T009: the dots open `EveryoneActionsSheet` holding today's actions (`panelFor(key, { sheet: true })`),
 * own family and someone else's; nothing is drawn inline under an Everyone row (FR-015–FR-017). The
 * sheet closes through the inline state's `close`, so closing saves nothing, and an action that
 * finishes closes it as it closes today's panel. Branch keeps its inline panel (FR-018).
 */
import React, { useCallback, useEffect, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { displayName, peopleCount } from '../../components/family/households';
import { useEveryoneRows } from '../../hooks/useEveryoneRows';
import { wordText } from '../../components/requests/requestsWording';
import { NewFamilyState } from './NewFamilyState';
import EveryoneActionsSheet from './EveryoneActionsSheet';
import { rowKeyOf, useInlineActions } from './inlineActions';

// Everyone has no households: each person is there once, under this one key.
const EVERYONE_KEY = 'everyone';

// Plan B2's row measures, shared by `useEveryoneSizes()` and the offer line.
const ROW_START = 12;
const CIRCLE = 38;
const CIRCLE_GAP = 8;
const INSET = 12;
// R4: the row's start, circle and gap plus 96 for the name. Narrower than that beside the controls,
// the row wraps and the star, dots and chevron drop below (NewPersonRow's outer row wraps to the end).
const NAME_MIN = 96;
// 126 final fix 7: the basis is set against iOS's 44 control band, so both platforms wrap at the same
// row width: with Android's 48 targets the three controls take 3 x 4 from the name minimum (84).
const IOS_TARGET = 44;
const CONTROLS = 3;
/** The main area's basis: the name minimum scales with the system text size (FR-021). */
const rowBasis = (target, fontScale) => ROW_START + CIRCLE + CIRCLE_GAP
  + NAME_MIN * fontScale - CONTROLS * (target - IOS_TARGET);
// The offer line starts at the text start: the row's start, circle and gap, less the children's inset.
const OFFER_START = ROW_START + CIRCLE + CIRCLE_GAP - INSET;

const layout = {
  // FR-005: 12 above (after the toolbar, or after the last surface's 4), 7 down to the surface.
  heading: { fontSize: 15, lineHeight: 20, fontWeight: '600', paddingTop: 12, paddingBottom: 7 },
  // One group's surface, for your own family's groups and for someone else's family (T005, T010).
  surface: { borderWidth: 1, borderRadius: 12, overflow: 'hidden', marginBottom: 4 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 12 },
  note: { fontSize: 13, lineHeight: 17, marginTop: 2 },
  // On its own line under the details, at the text start, with a full target (`minHeight` from the
  // sizes) and no negative margin, so it never overlaps the row's own press area (SC-005).
  offer: { justifyContent: 'center', alignItems: 'flex-start', paddingStart: OFFER_START },
  offerText: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
};

// The star's own touch area, at least 44.
const STAR_TARGET = { minWidth: 44, minHeight: 44 };

const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/** The viewer's own word for a row's relationship, or "Relationship not set", or nothing. */
const relationOf = (item) => (item.notSet
  ? 'Relationship not set'
  : item.relationship ? capitalise(wordText(item.relationship)) : null);

/** Plan B2: the Everyone row's sizes for `NewPersonRow`'s `everyone` prop. */
export function useEveryoneSizes() {
  const { panel } = useFrameColours();
  const target = Platform.OS === 'android' ? 48 : IOS_TARGET;
  const fontScale = useWindowDimensions().fontScale || 1;
  return useMemo(() => ({
    circle: CIRCLE,
    inset: INSET,
    name: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
    second: { fontSize: 13, lineHeight: 17, marginTop: 2 },
    rowStyle: { minHeight: 64, paddingVertical: 8, paddingStart: ROW_START, paddingEnd: 0, gap: CIRCLE_GAP, flexBasis: rowBasis(target, fontScale), flexShrink: 1 },
    iconColour: panel.secondary,
    iconSize: 20,
    target,
    marker: panel.accent,
  }), [panel.secondary, panel.accent, target, fontScale]);
}

/** One group's surface; a hairline divider between children only, never after the last. */
function GroupSurface({ children }) {
  const { panel } = useFrameColours();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View testID="everyone-group-surface" style={[layout.surface, { backgroundColor: panel.card[0], borderColor: panel.line }]}>
      {items.map((child, i) => (
        <React.Fragment key={child.key ?? i}>
          {i > 0 ? <View testID="everyone-divider" style={[layout.divider, { backgroundColor: panel.line }]} /> : null}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}

/** The stable star and dots a row takes, as `NewBranch` does. */
function useRowParts(model) {
  const { starFor, selectedId } = model.people;
  // T021: the dots open the person's actions (one at a time across the screen); 126 T009: in the
  // bottom sheet, not under the row.
  const actions = useInlineActions(model);
  const keyOf = (person) => rowKeyOf(EVERYONE_KEY, person.id);
  const starOf = (person) => (person.isMe || !starFor
    ? null : starFor(person.linkedUserId, person.name, STAR_TARGET));
  const dotsOf = (person) => (person.isMe ? undefined : actions.dotsFor(keyOf(person), person));
  const sheetOf = (person) => (person && !person.isMe ? actions.panelFor(keyOf(person), { sheet: true }) : null);
  return { starOf, dotsOf, sheetOf, close: actions.close, selectedId };
}

/** 126 T009: the person's actions in the bottom sheet; drawn only while that person's are open. */
function RowSheet({ person, parts }) {
  const sheet = parts.sheetOf(person);
  if (!sheet) return null;
  return (
    <EveryoneActionsSheet visible name={person.name} uri={person.avatar ?? null} onClose={parts.close}>
      {sheet}
    </EveryoneActionsSheet>
  );
}

function OfferLink({ offer, item, onChoose, target }) {
  const { panel } = useFrameColours();
  const label = offer.count > 0 ? `${offer.count} to share ›` : 'Choose ›';
  return (
    <Pressable
      testID={`family-offer-row-${item.userId}`}
      onPress={() => onChoose?.(offer, item)}
      accessibilityRole="button"
      accessibilityLabel={offer.count > 0 ? `${offer.count} to share, choose` : 'Choose memories to share'}
      style={[layout.offer, { minHeight: target }]}
    >
      <Text style={[layout.offerText, { color: panel.accent }]}>{label}</Text>
    </Pressable>
  );
}

function OwnRow({ item, count, offer, model, parts, sizes }) {
  const { panel } = useFrameColours();
  const name = item.name?.trim() || 'Unknown';
  // The tree-shaped person Classic hands on; only a tree box has one.
  const person = item.boxId
    ? { id: item.boxId, name, avatar: item.avatar, linkedUserId: item.userId, isMe: false }
    : null;
  const { user } = model.who;
  const isViewer = user?.id != null && item.userId === user.id;
  const open = model.people.onEveryonePress;
  const selected = parts.selectedId != null && (item.boxId ?? item.userId) === parts.selectedId;
  const openable = !!person || !!item.userId;
  return (
    <>
      <NewPersonRow
        name={name}
        displayName={displayName(name)}
        uri={item.avatar ?? null}
        you={isViewer}
        lines={[relationOf(item), typeof count === 'number' ? `${count} shared with you` : null]}
        extra={item.note ? <Text testID="new-everyone-note" style={[layout.note, { color: panel.secondary }]}>{item.note}</Text> : null}
        star={person ? parts.starOf(person) : null}
        onDots={person ? parts.dotsOf(person) : undefined}
        selected={selected}
        chevron={openable}
        onPress={openable ? () => open(item) : undefined}
        everyone={sizes}
      >
        {offer ? <OfferLink offer={offer} item={item} onChoose={model.extras.onChooseOffer} target={sizes.target} /> : null}
      </NewPersonRow>
      <RowSheet person={person} parts={parts} />
    </>
  );
}

function OwnEveryone({ model, onTotal }) {
  const { panel } = useFrameColours();
  const { accessToken, treeVersion, everyoneReload } = model.everyone;
  const state = useEveryoneRows(accessToken, treeVersion, everyoneReload);
  const parts = useRowParts(model);
  const sizes = useEveryoneSizes();
  const { offers = [] } = model.extras;
  const offerFor = useCallback((userId) => offers.find(
    (o) => o.personId === userId && (o.count > 0 || o.otherCount > 0),
  ), [offers]);
  const total = state.status === 'ok' && state.rows.length > 0 ? peopleCount(state.rows.length) : null;
  useEffect(() => {
    onTotal?.(total);
  }, [onTotal, total]);
  useEffect(() => () => onTotal?.(null), [onTotal]);

  if (state.status === 'loading') return <NewFamilyState text="Loading your family…" />;
  if (state.status === 'error') return <NewFamilyState text="Couldn't load your family" onRetry={state.retry} testID="everyone-retry" />;
  if (state.rows.length === 0) {
    return (
      <NewFamilyState
        text="No family yet"
        hint="When you and a relative confirm a link, they appear here."
        action={{ label: 'Add a family member', onPress: () => model.who.navigation.navigate('NewInvite', { kind: 'family' }), testID: 'everyone-add-family' }}
      />
    );
  }

  const groups = [
    ['Close family', state.rows.filter((r) => r.group === 'close')],
    ['Other family', state.rows.filter((r) => r.group !== 'close')],
  ].filter(([, rows]) => rows.length > 0);

  return (
    <View testID="new-everyone">
      {groups.map(([heading, rows]) => (
        <View key={heading}>
          <Text accessibilityRole="header" style={[layout.heading, { color: panel.text }]}>{`${heading} · ${rows.length}`}</Text>
          <GroupSurface>
            {rows.map((item) => (
              <OwnRow
                key={item.key}
                item={item}
                count={item.userId ? state.counts[item.userId] : undefined}
                offer={item.userId ? offerFor(item.userId) : undefined}
                model={model}
                parts={parts}
                sizes={sizes}
              />
            ))}
          </GroupSurface>
        </View>
      ))}
    </View>
  );
}

/** Someone else's family: that tree's people only, none of the viewer's own links merged in. */
function TheirEveryone({ model }) {
  const parts = useRowParts(model);
  const sizes = useEveryoneSizes();
  const people = model.tree.peopleData?.people || [];
  if (people.length === 0) return <NewFamilyState text="No family recorded yet" />;
  return (
    <View testID="new-everyone">
      <GroupSurface>
        {people.map((person) => {
          const meta = [person.birthYear ? `Born ${person.birthYear}` : null, person.location];
          return (
            <React.Fragment key={person.id}>
              <NewPersonRow
                name={person.name || ''}
                displayName={displayName(person.name || '')}
                uri={person.avatar ?? null}
                you={!!person.isMe}
                lines={meta}
                star={parts.starOf(person)}
                onDots={parts.dotsOf(person)}
                chevron
                onPress={() => model.people.onMemberPress(person)}
                everyone={sizes}
              />
              <RowSheet person={person} parts={parts} />
            </React.Fragment>
          );
        })}
      </GroupSurface>
    </View>
  );
}

export default function NewEveryone({ model, onTotal }) {
  return model.who.isFamilyOf ? <TheirEveryone model={model} /> : <OwnEveryone model={model} onTotal={onTotal} />;
}

export { NewEveryone };
