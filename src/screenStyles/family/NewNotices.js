/**
 * 088 T016 (FR-020): the notices above the New Family body, in Classic's order and under Classic's
 * conditions: the offers' load error with "Try again", the offer cards, one join notice per join not
 * yet kept with "Look" (own family only), the family notice, and the cut-short note with "Show
 * someone's family" (hidden on Everyone). Each is a card with the frame's rule and button styles.
 */
import React from 'react';
import { Text, View } from 'react-native';

import { Card } from '../frame/Card';
import { useFrameColours } from '../frame/useFrameColours';
import { InlineButton } from '../../components/newLook/inlineKit';
import { NewOfferCards } from './NewOfferCard';

const layout = {
  card: { paddingVertical: 6, paddingHorizontal: 8, marginBottom: 5, gap: 6 },
  text: { fontSize: 13 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
};

const firstNameOf = (name) => (name || '').split(' ')[0] || 'this person';

function NewNotice({ testID, text, button }) {
  const { panel } = useFrameColours();
  return (
    <View testID={testID}>
      <Card style={layout.card}>
        <Text style={[layout.text, { color: panel.text }]}>{text}</Text>
        {button ? <View style={layout.actions}><InlineButton testID={button.testID} label={button.label} onPress={button.onPress} /></View> : null}
      </Card>
    </View>
  );
}

export default function NewNotices({ model }) {
  const { isFamilyOf, familyNoticeText } = model.who;
  const { activeView, setActiveView } = model.tab;
  const { accessToken } = model.who;
  const { everyoneReload } = model.everyone;
  const { joins = [], offers, offersFailed, reloadOffers, offerGenerations, offersHidden, onOfferDone, onChooseOffer, openJoined } = model.extras;
  return (
    <View testID="new-notices">
      {!isFamilyOf && offersFailed ? (
        <View testID="family-offers-failed">
          <NewNotice
            text="Couldn't check whether any family is missing memories you shared. Nothing was changed."
            button={{ testID: 'family-offers-retry', label: 'Try again', onPress: reloadOffers }}
          />
        </View>
      ) : null}
      {!isFamilyOf ? (
        <NewOfferCards
          accessToken={accessToken}
          offers={offers}
          generations={offerGenerations}
          hidden={offersHidden}
          reloadKey={everyoneReload}
          onChoose={onChooseOffer}
          onDone={onOfferDone}
        />
      ) : null}
      {!isFamilyOf ? joins.filter((j) => j.kept === false).map((j) => (
        <NewNotice
          key={j.id}
          testID={`join-notice-${j.id}`}
          text={`We joined 2 boxes for ${firstNameOf(j.result?.name ?? j.keep?.name)}.`}
          button={{ testID: `join-notice-look-${j.id}`, label: 'Look', onPress: () => openJoined(j) }}
        />
      )) : null}
      {familyNoticeText ? <NewNotice testID="family-notice" text={familyNoticeText} /> : null}
      {model.tree.truncated ? (
        <NewNotice
          testID="family-truncated"
          text="This family is bigger than what is shown here."
          button={activeView !== 'members'
            ? { testID: 'family-truncated-show', label: "Show someone's family", onPress: () => setActiveView('members') }
            : null}
        />
      ) : null}
    </View>
  );
}
