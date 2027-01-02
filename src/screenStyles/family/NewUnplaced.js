/**
 * 088 T016 (FR-020): "Family, connection not known yet" in the New look, and the line for a link
 * that could not be found. The conditions are Classic's `UnplacedCard`: nothing when nobody is
 * waiting; "Place in the tree" only for a person with an account (`onPlaceAccount`) or a box you
 * typed yourself (`onPlace`). Own family only (the caller decides).
 *
 * A person with an account: when their link is found the screen sets `wordTarget` (Classic opens
 * ChangeWordSheet on it), and New draws the change-word area inline under the row that was pressed,
 * with Classic's requests; `onWordClose` closes it as Classic's sheet closes. It is one at a time
 * with the person actions, and closes when its row stops being drawn.
 *
 * 111 T009 (FR-014, US4-4): below the tree, with no dot or line, in the chosen design's frame
 * (`look`: 'cards' A, 'open' B) through `BranchGroup`, with its header (the title and its help
 * line) and `NewPersonRow branch` rows. The words and handlers are today's.
 */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { useFrameColours } from '../frame/useFrameColours';
import { NewPersonRow } from '../../components/newLook/NewPersonRow';
import { InlineButton } from '../../components/newLook/inlineKit';
import { NewInlineChangeWord } from '../../components/newLook/NewInlineChangeWord';
import { displayName } from '../../components/family/households';
import { InlineActionsContext } from './inlineActions';
import { BranchGroup } from './NewBranch';

const TITLE = 'Family, connection not known yet';
const HINT = 'You know they are family. Place them in the tree when you know how.';

const layout = {
  place: { flexDirection: 'row', justifyContent: 'flex-end', paddingBottom: 4 },
  missing: { fontSize: 11, opacity: 0.75, textAlign: 'center', paddingVertical: 12 },
};

export default function NewUnplaced({
  people, viewerId, onPlace, onPlaceAccount, linkMissing, wordTarget, onWordClose, look = 'cards', above = true,
}) {
  const { panel } = useFrameColours();
  const actions = useContext(InlineActionsContext);
  // The account row whose "Place in the tree" was pressed: the change-word area goes under it.
  const [placingId, setPlacingId] = useState(null);
  // The latest tap wins: Place closes any open actions, so actions open when the link arrives were
  // opened after it (dots tapped while the link was on its way). They stay; the word area is dropped.
  const actionsOpen = !!actions?.open;
  const placing = wordTarget && !actionsOpen
    ? (people || []).find((p) => p.id === placingId && p.name === wordTarget.name) : null;

  // The row gone (or this card no longer drawn) while the area is open: close it, so nothing
  // invisible stays open.
  const latest = useRef({ wordTarget, onWordClose });
  latest.current = { wordTarget, onWordClose };
  const rowGone = !!wordTarget && !!placingId && !placing;
  // Also covers the actions being open: the word area is closed, not just hidden, so it never
  // comes back when they close.
  useEffect(() => { if (rowGone) onWordClose?.(); }, [rowGone, onWordClose]);
  useEffect(() => () => { if (latest.current.wordTarget) latest.current.onWordClose?.(); }, []);

  const place = (p, account) => {
    if (wordTarget) onWordClose?.();
    actions?.close?.();
    if (account) {
      setPlacingId(p.id);
      onPlaceAccount?.(p);
    } else {
      onPlace?.(p);
    }
  };
  return (
    <>
      {people && people.length > 0 ? (
        <BranchGroup
          look={look}
          above={above}
          testID="unplaced-card"
          title={TITLE}
          titleRole="header"
          hint={HINT}
          rows={people.map((p) => {
            const account = p.hasAccount === true;
            const mine = p.addedByHand === true && !!viewerId && p.ownerId === viewerId;
            return (
              <NewPersonRow
                key={p.id}
                branch
                name={p.name || ''}
                displayName={displayName(p.name || '')}
                uri={p.avatar ?? null}
                lines={[p.addedByHand === true ? 'Added by hand, no account' : null]}
              >
                {account || mine ? (
                  <View style={layout.place}>
                    <InlineButton
                      testID={`unplaced-place-${p.id}`}
                      label="Place in the tree"
                      accessibilityLabel={`Place ${p.name} in the tree`}
                      onPress={() => place(p, account)}
                    />
                  </View>
                ) : null}
                {placing && placing.id === p.id ? (
                  <NewInlineChangeWord target={wordTarget} pendingWord={wordTarget.pendingWord} onClose={onWordClose} />
                ) : null}
              </NewPersonRow>
            );
          })}
        />
      ) : null}
      {linkMissing ? (
        <Text testID="unplaced-link-missing" style={[layout.missing, { color: panel.text }]}>
          Their connection could not be found right now. Try again later.
        </Text>
      ) : null}
    </>
  );
}
