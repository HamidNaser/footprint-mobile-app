/**
 * 033 T026: `Gateway.js` -- the way into a parent's life, below the highlights at the start of a
 * life (FR-017: "At the start of a life the parents' lives MUST be offered below the highlights,
 * as on the web.").
 *
 * <p>
 * <b>"Start of a life" is the server's own signal, not a client guess.</b> `contracts/server-
 * calls.md` already lists `gateway` as part of the phone's own highlights read (`GET
 * /lifeline/{personId}/year/{y}?view=highlights&path=`), and the backend's own
 * `LifelineYearDetailResponse` (`Footprint.Hub.Contracts`) carries both `IsBirthYear` and
 * `Gateway` -- the same pair the web's own `lifelineService.js` mock builds (`gateway:
 * isBirthYear ? MOCK_LINEAGE.filter(father/mother) : []`). So this component does not recompute
 * "is this a birth year" from the years list itself -- doing that client-side would be genuinely
 * ambiguous exactly where the task brief's own "When you're in over your head" note warns it
 * would (a birth year with no memories of its own would not be "the earliest listed year"). It
 * simply renders whatever `gateway` the year's own highlights read came back with, empty or not.
 * `TimelineScreen.js` hands it `highlightsYear.yearData?.gateway` unchanged -- no new fetch, no
 * second read of the years list.
 * </p>
 *
 * <p>
 * <b>A direct, simpler port of the web's own `LifelineMoments.jsx`</b> (`foot-print-web`
 * `origin/main` `src/pages/Timeline/components/`, read with `git show origin/main:...`, never
 * edited): a kicker, a title, a one-line explanation, then one branch per parent the backend
 * actually sent -- never a placeholder for a parent it did not, because the backend's own
 * `Gateway` list is already filtered to the parents that exist. This is the one place this
 * component's own rule differs from `PeopleRail.js`'s own generation switch (which keeps both
 * father/mother halves drawn, one dimmed, so its row does not jump around as its three-
 * generation window scrolls): Gateway is a one-time offer at the bottom of a page, with no such
 * window to keep steady, so there is nothing gained by drawing a disabled half for a parent
 * nobody recorded.
 * </p>
 *
 * <p>
 * <b>Choosing a parent reuses `PeopleRail.js`'s own person-switch cascade, not a second one.</b>
 * `onSelectParent` is handed the backend's own parent object unchanged -- the same shape
 * `PeopleRail.js`'s own `onSelectPerson` already receives from a face tap. `TimelineScreen.js`
 * (033 T26) wires both call sites to the very same `selectPerson`/`crossIntoParent` cascade, so
 * this file carries no `year`/`mode`/`focus`/`openEntryId` reset logic of its own (FR-022).
 * </p>
 *
 * <p>
 * <b>Wording is drafted, not ported from the web's book metaphor.</b> The web's own copy keeps
 * "Turn the page into a parent's life" -- a page-flip the phone has no equivalent of
 * (`PeopleRail.js`'s own header already drops the web's book/`columns` layout for the same
 * reason, FR-028). `timelineWording.js`'s own "phone-only additions" section drafts this
 * component's heading/title/subtitle/branch text instead; the prototype's own note is explicit
 * that wording is settled only where `spec.md` states it, which this is not.
 * </p>
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

import Avatar from '../Avatar';
import { shortName } from './PeopleRail';
import {
  TIMELINE_GATEWAY_KICKER_TEXT,
  TIMELINE_GATEWAY_TITLE_TEXT,
  TIMELINE_GATEWAY_SUBTITLE_TEXT,
  timelineGatewayFromYearText,
} from './timelineWording';
import { makeStyles } from '../../theme/makeStyles';





/**
 * @param {Array<{personId: string, name: string, avatar: string|null, birthYear: number,
 *   relationship: 'father'|'mother'}>} [gateway] the open year's own `gateway` list -- empty (or
 *   absent) everywhere but the start of a life.
 * @param {(parent: object) => void} [onSelectParent] a branch was tapped, with that branch's own
 *   parent object.
 */
export default function Gateway({ gateway = [], onSelectParent }) {
  const styles = useStyles();
  if (!gateway || gateway.length === 0) return null;

  return (
    <View style={styles.container} testID="timeline-gateway">
      <Text style={styles.kicker}>{TIMELINE_GATEWAY_KICKER_TEXT}</Text>
      <Text style={styles.title}>{TIMELINE_GATEWAY_TITLE_TEXT}</Text>
      <Text style={styles.subtitle}>{TIMELINE_GATEWAY_SUBTITLE_TEXT}</Text>

      <View style={styles.branches}>
        {gateway.map((parent) => {
          const name = shortName(parent);
          const fromYearText = timelineGatewayFromYearText(parent?.birthYear);
          return (
            <TouchableOpacity
              key={parent?.personId ?? parent?.relationship}
              testID={`gateway-branch-${parent?.personId ?? parent?.relationship}`}
              style={styles.branch}
              onPress={() => onSelectParent?.(parent)}
              accessibilityRole="button"
              accessibilityLabel={
                fromYearText ? `Show ${name}'s timeline, ${fromYearText}` : `Show ${name}'s timeline`
              }
            >
              <Avatar src={parent?.avatar} name={name} size={40} />
              <Text style={styles.branchName}>{name}</Text>
              {!!fromYearText && <Text style={styles.branchYear}>{fromYearText}</Text>}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    marginTop: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.timelineLine,
    backgroundColor: p.timelineGateway,
  },
  kicker: {
    color: p.timelineMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  title: {
    color: p.timelineText,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 6,
  },
  subtitle: {
    color: p.timelineMuted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
  branches: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 14,
  },
  branch: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.timelineLine,
    minWidth: 110,
  },
  branchName: {
    color: p.timelineText,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  branchYear: {
    color: p.timelineMuted,
    fontSize: 11,
    marginTop: 2,
  },
}));
