/**
 * FamilyScreen - Family Tree View
 *
 * Displays family connections in two views:
 * - List: Flat list of family members
 * - Me/Branch: Hierarchical tree showing generations
 *
 * Matches web app (footprint-web-app) functionality.
 *
 * **Two routes, one screen (038 T008/T013).** `FamilyStack` renders this component as both
 * `FamilyHome` -- the viewer's own family, everything below unchanged -- and `FamilyOf`, somebody
 * else's. In `FamilyOf` mode the tree comes from `family/of/{userId}` (handed over in memory by
 * T012, or loaded here), the tree owner heads their own card, a `ViewingBar` sits under the tabs,
 * and the family is read-only: no + badge, no add button, and no ⋮ on whichever person in that
 * tree is the signed-in viewer (FR-013). Nothing of another person's family is ever written to
 * `useFamilyTree`'s cache, or to any other store (FR-007).
 */

import React, { useState, memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import {
  routeForHeadTap,
  summaryMemberId,
  personRouteParams,
  householdRouteParams,
  isOwnLoneCard,
  ownJournalRouteParams,
} from './familyTapRouting';
import { useFamilyTree } from '../hooks/useFamilyTree';
import { subscribeFamilyChanged, subscribeFamilyChangedDebounced } from '../services/familyChanged';
import { useFamilyView } from '../context/FamilyViewContext';
import { useConnectionStars } from '../hooks/useConnectionStars';
import { shortName } from '../utils/shortName';
import PersonSheet from '../components/family/PersonSheet';
import BlockPersonSheet from '../components/requests/BlockPersonSheet';
import UnplacedCard from '../components/family/UnplacedCard';
import ChangeWordSheet from '../components/requests/ChangeWordSheet';
import { proposedWordOf, wordText } from '../components/requests/requestsWording';
import { findFamilyLink } from '../services/RequestsService';
import RemoveSheet from '../components/requests/RemoveSheet';
import { deleteFamilyLink } from '../services/ProfileService';
import RequestsBanner from '../components/requests/RequestsBanner';
import FamilyViewSwitch from '../components/family/FamilyViewSwitch';
import AddSomeoneSheet, { InviteButton } from '../components/requests/AddSomeoneSheet';
import InviteLinkSheet from '../components/requests/InviteLinkSheet';
import { senderNameOf } from '../components/requests/invitationShare';
import { useWaitingCount } from '../hooks/useWaitingCount';
import ViewingBar from '../components/family/ViewingBar';
import FamilyOfferCard from '../components/family/FamilyOfferCard';
import { getFamilyOffers, refreshLocalMemories } from '../services/FamilyOfferService';
import { menuFor, familyPrivateReason, notOnFootPrintReason } from './personMenuRules';
import { getFamilyAccess, getFamilyOf, getEveryone, getMemoryCounts, answerProbable, getJoins, settledJoinIds } from '../services/FamilyService';
import { putFamilyOfData, takeFamilyOfData } from './familyOfHandoff';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';
import FamilyFace, { MIN_SIZE as MIN_FACE } from '../components/family/FamilyFace';
import HouseholdCard from '../components/family/HouseholdCard';
import { householdsOf, listHouseholdsOf, householdKeyOf, faceIdOf, displayName } from '../components/family/households';
import { familyNameOf } from '../utils/familyName';

/** 078 FR-001: the couple's faces, a step up from the children's (the phone's range is 48 to 64). */
const COUPLE_FACE = 56;

/**
 * 078 final review (P1): the location button's place (its style below), and the room every
 * Family scroll view leaves under its last row so that row can scroll clear of it and of the
 * app's "+" under it (CaptureFab, `bottom: 20`). Without it the last household's chevron and
 * menus sat under the two buttons.
 */
const FAB_BOTTOM = 92;
const FAB_SIZE = 56;
const FAB_CLEARANCE = FAB_BOTTOM + FAB_SIZE + 16;

/** "Salma Haddad" -> "Salma"; matches the fallback `PersonSheet`/`personMenuRules` use. */
const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

function firstNameOf(name) {
  return (name || '').split(' ')[0] || 'this person';
}

/**
 * The "Show First's family" notice's wording (038-Q2/038-Q3): the real reason once it's known
 * -- `private`/`notFound` reuse the exact words `menuFor`'s advisory check already shows
 * elsewhere -- never a guess, and never the generic line for a settled "not allowed" fact. A
 * genuine technical problem (`cannotCheck`, or a thrown fetch) keeps today's wording exactly as
 * it is, so it is never mistaken for someone saying no.
 */
function familyNoticeText({ name, status, gender }) {
  if (status === 'private') return familyPrivateReason(name, gender);
  if (status === 'notFound') return notOnFootPrintReason(name);
  return `Can't show ${name}'s family right now`;
}

// Theme colors

/**
 * The ⋮ beside a person (038 T011, FR-001): opens `PersonSheet` for everyone but the signed-in
 * person, whose own box never gets one (spec Edge Cases). `person` is the raw tree/list/members
 * shape -- `menuFor` (called from the screen, once a person is chosen) decides what it offers.
 */
const PersonMenuButton = memo(({ person, onPress, style }) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (!person || person.isMe) return null;
  return (
    <TouchableOpacity
      testID="person-menu-button"
      accessibilityRole="button"
      accessibilityLabel={`More options for ${person.name}`}
      style={[styles.menuButton, style]}
      onPress={() => onPress?.(person)}
    >
      <Ionicons name="ellipsis-vertical" size={16} color={palette.textGrey} />
    </TouchableOpacity>
  );
});

/** 072 FR-004: the years a box shows ("Born 1921, died 2019"), or null when it has none. */
function yearsLine({ birthYear, deathYear, hasDied }) {
  if (hasDied && !deathYear) return birthYear ? `Born ${birthYear}, died` : 'Died';
  if (birthYear && deathYear) return `Born ${birthYear}, died ${deathYear}`;
  if (birthYear) return `Born ${birthYear}`;
  if (deathYear) return `Died ${deathYear}`;
  return null;
}

/** 072 FR-004: a relative typed in by hand, with no account of their own. */
const HandBadge = ({ person }) => {
  const styles = useStyles();
  if (!person?.addedByHand) return null;
  return (
    <View testID="added-by-hand" style={styles.handBadge}>
      <Text style={styles.handBadgeText}>Added by hand, no account</Text>
    </View>
  );
};

/**
 * 078: one person as a row on Family -- their face (photo, else a drawn face; never initials) in
 * the household's ring, the name (wrapping, never cut off), and what today's rows show beside it.
 * `selected` marks the person last chosen (FR-004); it changes nothing about what a tap opens.
 *
 * `readOnly` (038 T013, FR-013): somebody else's family carries no add button.
 */
const FamilyMemberRow = memo(({
  member, role, onPress, renderStar, onMenuPress, readOnly, ringColor, size = MIN_FACE, selected, selectedColours, label, lines,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <TouchableOpacity
      style={[styles.memberRow, selected && [styles.memberRowSelected, selectedColours || { borderColor: ringColor || palette.primary }]]}
      onPress={() => onPress?.(member)}
      accessibilityLabel={label || (role ? `${member.name}, ${role}` : member.name)}
      accessibilityState={selected ? { selected: true } : undefined}
    >
      <FamilyFace
        id={faceIdOf(member)}
        name={member.name || ''}
        photo={member.avatar}
        size={size}
        ringColor={ringColor || palette.primary}
        style={styles.faceGap}
      />
      <View style={styles.memberNameColumn}>
        <Text style={styles.memberName}>{displayName(member.name)}</Text>
        {role ? <Text style={styles.roleLabel}>({role})</Text> : null}
        {(lines || []).map((line) => <Text key={line} style={styles.captionText}>{line}</Text>)}
        {member.with ? <Text testID="branch-caption" style={styles.captionText}>with {member.with}</Text> : null}
        {!lines && member.addedByHand && yearsLine(member) ? <Text style={styles.captionText}>{yearsLine(member)}</Text> : null}
        <HandBadge person={member} />
      </View>
      {renderStar?.(member)}
      <PersonMenuButton person={member} onPress={onMenuPress} />
    </TouchableOpacity>
  );
});

/** What a household's head is called in its row's accessibility label (027 FR-012). */
const headLabel = (head) => (head.birthYear ? `${head.name}, born ${head.birthYear}` : head.name);
const spouseRole = (spouse) => (spouse.gender === 'female' ? 'wife' : spouse.gender === 'male' ? 'husband' : undefined);

/**
 * 078 FR-003: an open household on Branch -- the couple as two rows, then "Children · N" with the
 * children on a branch line in the household colour.
 * - Tap the head = what the head card always opened (the household, or the owner's own journal)
 * - Tap the partner or a child = that person's own journal
 */
const HouseholdBody = memo(({
  household, onFamilyPress, onMemberPress, renderStar, onMenuPress, readOnly, selectedId, birthYears,
}) => {
  const styles = useStyles();
  const { head, spouse, children, colour, selected: selectedColours } = household;
  // 078 final review (P2): the partner's and each child's years, as the head's. A Branch row
  // carries a birth year only for a box added by hand, so the year comes from the people the
  // screen already loaded (`birthYears`, from the Everyone/members data) -- nothing new is loaded.
  const linesOf = (person) => {
    const line = yearsLine({ ...person, birthYear: person.birthYear ?? birthYears?.get(person.id) ?? null });
    return line ? [line] : [];
  };
  return (
    <>
      <FamilyMemberRow
        member={head}
        label={headLabel(head)}
        lines={yearsLine(head) ? [yearsLine(head)] : []}
        onPress={onFamilyPress}
        renderStar={renderStar}
        onMenuPress={onMenuPress}
        readOnly={readOnly}
        ringColor={colour}
        size={COUPLE_FACE}
        selected={selectedId === head.id}
        selectedColours={selectedColours}
      />
      {(spouse || children.length > 0) && (
        <View testID="branch-box">
          {spouse && (
            <FamilyMemberRow
              member={spouse}
              role={spouseRole(spouse)}
              lines={linesOf(spouse)}
              onPress={onMemberPress}
              renderStar={renderStar}
              onMenuPress={onMenuPress}
              readOnly={readOnly}
              ringColor={colour}
              size={COUPLE_FACE}
              selected={selectedId === spouse.id}
              selectedColours={selectedColours}
            />
          )}
          {children.length > 0 && (
            <>
              <Text style={styles.childrenLabel}>{`Children · ${children.length}`}</Text>
              <View testID="household-children" style={[styles.branchLine, { borderLeftColor: colour }]}>
                {children.map((child) => (
                  <FamilyMemberRow
                    key={child.id}
                    member={child}
                    lines={linesOf(child)}
                    onPress={onMemberPress}
                    renderStar={renderStar}
                    onMenuPress={onMenuPress}
                    readOnly={readOnly}
                    ringColor={colour}
                    size={MIN_FACE}
                    selected={selectedId === child.id}
                    selectedColours={selectedColours}
                  />
                ))}
              </View>
            </>
          )}
        </View>
      )}
    </>
  );
});

/**
 * 078 FR-004: which households are open -- screen-only state, never stored. At start the first is
 * open, and the selected person's household is open whenever Family shows (`visit` changes each time
 * the viewer comes back), so open/closed is never remembered between visits. Toggling selects nobody.
 */
function useOpenHouseholds(households, selectedId, visit, firstOpen = true) {
  const selectedKey = householdKeyOf(households, selectedId);
  const startState = () => (selectedKey != null ? { [selectedKey]: true } : {});
  const [toggled, setToggled] = useState(startState);
  const lastVisit = useRef(visit);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    setToggled(startState());
  }, [visit]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstKey = households[0]?.key;
  const isOpen = useCallback((key) => (
    toggled[key] !== undefined ? toggled[key] : firstOpen && key === firstKey
  ), [toggled, firstKey, firstOpen]);
  const toggle = useCallback((key) => {
    setToggled((t) => {
      const now = t[key] !== undefined ? t[key] : firstOpen && key === firstKey;
      return { ...t, [key]: !now };
    });
  }, [firstKey, firstOpen]);
  return [isOpen, toggle];
}

/** 072 FR-006: how a "probably" word reads in the question ("AuntOrUncle" is the neutral pair). */
const PROBABLE_WORDS = { AuntOrUncle: 'aunt or uncle', NieceOrNephew: 'niece or nephew' };
const NEUTRAL_CHOICES = { AuntOrUncle: ['Aunt', 'Uncle'], NieceOrNephew: ['Niece', 'Nephew'] };
const probableWordText = (word) => PROBABLE_WORDS[word] || wordText(word);

/**
 * 072 T021 (FR-006, screen 14): a relative worked out from others, as a dashed question with a tick and a cross.
 * Never a fact before a tick. A tick or cross is sent to the server and the family is read again by the hook
 * (`familyChanged`); a refused or offline answer leaves the box where it is and says so. No answer: it stays.
 */
const ProbableBox = memo(({ member, accessToken }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [failure, setFailure] = useState(null);
  const { first } = shortName(member.name);
  const { word, viaName } = member.probable;
  const choices = NEUTRAL_CHOICES[word];

  const send = async (answer, chosen) => {
    setBusy(true);
    setFailure(null);
    try {
      await (answer === 'confirmed'
        ? answerProbable(accessToken, member.id, 'confirmed', chosen)
        : answerProbable(accessToken, member.id, 'dismissed'));
      setChoosing(false);
    } catch (e) {
      setFailure(e?.offline
        ? 'A connection is needed to answer this. Nothing was saved.'
        : "Couldn't save your answer. Nothing was changed, try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="probable-box" style={styles.probableBox}>
      <FamilyFace id={faceIdOf(member)} name={member.name || ''} photo={member.avatar} size={MIN_FACE} ringColor={palette.textGrey} />
      <View style={styles.probableBody}>
        <Text style={styles.memberName}>{`${first}, probably your ${probableWordText(word)}?`}</Text>
        {member.birthYear ? <Text style={styles.captionText}>{`Born ${member.birthYear}`}</Text> : null}
        {viaName ? <Text style={styles.captionText}>{`worked out from ${viaName}'s family`}</Text> : null}
        {choosing && choices ? (
          <View style={styles.probableActions}>
            {choices.map((c) => (
              <TouchableOpacity
                key={c}
                testID={`probable-word-${c}`}
                disabled={busy}
                style={styles.retryButton}
                onPress={() => send('confirmed', c)}
                accessibilityRole="button"
                accessibilityLabel={`${first} is my ${c.toLowerCase()}`}
              >
                <Text style={styles.retryText}>{c}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              testID="probable-back"
              disabled={busy}
              style={styles.probableIcon}
              onPress={() => { setChoosing(false); setFailure(null); }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={20} color={palette.textGrey} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.probableActions}>
            <TouchableOpacity
              testID="probable-tick"
              disabled={busy}
              style={styles.probableIcon}
              onPress={() => (choices ? setChoosing(true) : send('confirmed'))}
              accessibilityRole="button"
              accessibilityLabel={`Yes, ${first} is my ${probableWordText(word)}`}
            >
              <Ionicons name="checkmark" size={20} color={palette.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              testID="probable-cross"
              disabled={busy}
              style={styles.probableIcon}
              onPress={() => send('dismissed')}
              accessibilityRole="button"
              accessibilityLabel={`No, ${first} is not my ${probableWordText(word)}`}
            >
              <Ionicons name="close" size={20} color={palette.textGrey} />
            </TouchableOpacity>
          </View>
        )}
        {failure ? <Text testID="probable-failure" style={styles.noticeText}>{failure}</Text> : null}
      </View>
    </View>
  );
});

/**
 * Branch View - Hierarchical tree view ("Me" tab)
 */
const BranchView = memo(({
  data, onFamilyPress, onMemberPress, renderStar, isLoading, error, onRetry, standInOwner, onMenuPress,
  readOnly, footer, accessToken, selectedId, visit, birthYears,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const fromTree = data?.branches || [];
  // The tree has no entry for the owner (or nothing at all): show the owner from the account (R4).
  // `standInOwner` is the *viewer*, so there is deliberately none in `FamilyOf` mode (038 T013):
  // drawing the viewer's own card inside somebody else's family would be a lie about whose
  // family is on screen. Nothing is shown there instead.
  const branches = fromTree.length > 0 ? fromTree : standInOwner ? [standInOwner] : [];
  // 078: each card is a household, coloured by its place in this list (same order as the web's).
  const households = useMemo(() => householdsOf(branches, palette), [branches, palette]);
  const [isOpen, toggle] = useOpenHouseholds(households, selectedId, visit);
  // 027 FR-017..FR-020 (research R3): the tab is never blank.
  if (!data && isLoading) {
    return (
      <View style={styles.membersEmpty}>
        <Ionicons name="hourglass-outline" size={34} color={palette.textCoolMuted} />
        <Text style={styles.membersEmptyTitle}>Loading your family…</Text>
      </View>
    );
  }
  if (!data && error) {
    return (
      <View style={styles.membersEmpty}>
        <Ionicons name="cloud-offline-outline" size={34} color={palette.textCoolMuted} />
        <Text style={styles.membersEmptyTitle}>Couldn't load your family</Text>
        <TouchableOpacity
          style={styles.retryButton}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Try again"
        >
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const ownerAlone = branches.length === 1 && isOwnLoneCard(branches[0]) && !(data?.byWord || []).length;

  return (
    <ScrollView style={styles.branchScrollView} contentContainerStyle={styles.clearOfFabs} showsVerticalScrollIndicator={false}>
      <View style={styles.branchTree}>
        {households.map((household) => (
          <View key={household.key} style={styles.householdGap}>
            <HouseholdCard household={household} open={isOpen(household.key)} onToggle={toggle}>
              <HouseholdBody
                household={household}
                onFamilyPress={onFamilyPress}
                onMemberPress={onMemberPress}
                renderStar={renderStar}
                onMenuPress={onMenuPress}
                readOnly={readOnly}
                selectedId={selectedId}
                birthYears={birthYears}
              />
            </HouseholdCard>
            {/* The line up to the next household, only where a real parent link exists (072 FR-004) */}
            {household.head.linksDown && (
              <View testID="branch-connector" style={[styles.verticalConnector, { borderLeftColor: household.colour }]} />
            )}
          </View>
        ))}
        {/* 072: people placed by a word, no line: a question until ticked, then an ordinary row with the word. */}
        {(data?.byWord || []).map((m) => (m.probable && !readOnly ? (
          <ProbableBox key={m.id} member={m} accessToken={accessToken} />
        ) : (
          <FamilyMemberRow
            key={m.id}
            member={m}
            role={m.relationWord ? wordText(m.relationWord) : null}
            onPress={onMemberPress}
            renderStar={renderStar}
            onMenuPress={onMenuPress}
            readOnly={readOnly}
            selected={selectedId === m.id}
          />
        )))}
        {ownerAlone && <Text style={styles.membersEmptyHint}>No family recorded yet.</Text>}
      </View>
      {footer}
    </ScrollView>
  );
});

/**
 * List View Family Card (078 FR-005) - one couple as a card in its household colour: the first
 * person on top, the second below with the chevron that opens or closes their relatives.
 * - Tap primary (head) = view family journal (group), as today
 * - Tap spouse/children = view individual journal, as today
 * - The chevron only opens or closes; it selects nobody. Open or closed is this card's own state,
 *   never stored: the viewer's own couple (or the selected person's) starts open, and the card
 *   starts again whenever Family shows (`visit`).
 */
const ListFamilyCard = memo(({
  family, household, onFamilyPress, onMemberPress, renderStar, onMenuPress, readOnly, selectedId, visit,
}) => {
  const styles = useStyles();
  const hasChildren = family.children && family.children.length > 0;
  const startOpen = () => !!family.isMe || (hasChildren && family.children.some((c) => c.id === selectedId));
  const [expanded, setExpanded] = useState(startOpen);
  const lastVisit = useRef(visit);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    setExpanded(startOpen());
  }, [visit]); // eslint-disable-line react-hooks/exhaustive-deps
  const { colour, tint, writing } = household;

  const chevron = hasChildren ? (
    <TouchableOpacity
      testID="family-list-chevron"
      style={styles.chevronButton}
      onPress={() => setExpanded((e) => !e)}
      accessibilityRole="button"
      accessibilityLabel={expanded ? 'Hide relatives' : 'Show relatives'}
      accessibilityState={{ expanded }}
    >
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={writing} />
    </TouchableOpacity>
  ) : null;

  const face = (person, size) => (
    <FamilyFace
      id={faceIdOf(person)}
      name={person.name || ''}
      photo={person.avatar}
      size={size}
      ringColor={colour}
      style={styles.faceGap}
    />
  );
  const selectedStyle = (person) => (selectedId === person.id ? [styles.memberRowSelected, household.selected] : null);
  const selectedState = (person) => (selectedId === person.id ? { selected: true } : undefined);

  return (
    <View testID="family-list-card" style={[styles.listCard, { backgroundColor: tint, borderColor: colour }]}>
      {/* Primary member - Tap for family journal */}
      <TouchableOpacity
        style={[styles.listMemberRow, selectedStyle(family)]}
        onPress={() => onFamilyPress?.(family)}
        accessibilityLabel={family.name}
        accessibilityState={selectedState(family)}
      >
        {face(family, COUPLE_FACE)}
        <Text style={styles.listMemberName}>
          {family.name}
          {family.role && <Text style={styles.roleLabel}> ({family.role})</Text>}
        </Text>
        {/* The head person's star (028); the row's tap still opens the household */}
        {renderStar?.(family)}
        {!family.spouse && chevron}
        <PersonMenuButton person={family} onPress={onMenuPress} />
      </TouchableOpacity>

      {/* Spouse, with the chevron for the couple's relatives */}
      {family.spouse && (
        <TouchableOpacity
          style={[styles.listMemberRow, selectedStyle(family.spouse)]}
          onPress={() => onMemberPress?.(family.spouse)}
          accessibilityLabel={family.spouse.role ? `${family.spouse.name}, ${family.spouse.role}` : family.spouse.name}
          accessibilityState={selectedState(family.spouse)}
        >
          {face(family.spouse, COUPLE_FACE)}
          <Text style={styles.listMemberName}>
            {family.spouse.name}
            <Text style={styles.roleLabel}> ({family.spouse.role})</Text>
          </Text>
          {renderStar?.(family.spouse)}
          {chevron}
          <PersonMenuButton person={family.spouse} onPress={onMenuPress} />
        </TouchableOpacity>
      )}

      {/* Children (expanded), on a branch line in the household colour */}
      {hasChildren && expanded && (
        <View style={styles.listChildrenSection}>
          <Text style={styles.listChildrenLabel}>Children</Text>
          <View style={[styles.branchLine, { borderLeftColor: colour }]}>
            {family.children.map((child) => (
              <TouchableOpacity
                key={child.id}
                style={[styles.listMemberRow, selectedStyle(child)]}
                onPress={() => onMemberPress?.(child)}
                accessibilityLabel={child.name}
                accessibilityState={selectedState(child)}
              >
                {face(child, MIN_FACE)}
                <Text style={styles.listMemberName}>
                  {child.name}
                </Text>
                {renderStar?.(child)}
                <PersonMenuButton person={child} onPress={onMenuPress} />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}
    </View>
  );
});

/**
 * List View - Flat list of families ("List" tab)
 */
/**
 * Every individual, flat, one row each.
 *
 * The other two views group people into households, and once selecting anybody there
 * opened their whole family there was no way left to reach one person on their own. This
 * is that way: a row here is one person's journal and never a household, however many
 * relatives they have.
 *
 * Ordered oldest first, so a family reads down the generations.
 */
const MembersView = memo(({ data, onMemberPress, isLoading, renderStar, onMenuPress, readOnly }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const people = data?.people || [];

  if (people.length === 0) {
    return (
      <View style={styles.membersEmpty}>
        <Ionicons
          name={isLoading ? 'hourglass-outline' : 'people-outline'}
          size={34}
          color={palette.textCoolMuted}
        />
        <Text style={styles.membersEmptyTitle}>
          {isLoading ? 'Loading your family…' : 'No family recorded yet'}
        </Text>
        {/* The hint is about *your* tree, so it has no business in somebody else's (T013). */}
        {!isLoading && !readOnly && (
          <Text style={styles.membersEmptyHint}>
            People you add to your family tree will appear here.
          </Text>
        )}
      </View>
    );
  }

  return (
    <ScrollView style={styles.listScrollView} contentContainerStyle={styles.clearOfFabs} showsVerticalScrollIndicator={false}>
      <View style={styles.membersContainer}>
        {people.map((person) => (
          <TouchableOpacity
            key={person.id}
            style={styles.memberListRow}
            onPress={() => onMemberPress?.(person)}
            activeOpacity={0.7}
          >
            <FamilyFace id={faceIdOf(person)} name={person.name || ''} photo={person.avatar} size={MIN_FACE} ringColor={palette.primary} />
            <View style={styles.memberListIdentity}>
              <Text style={styles.memberListName}>
                {person.name}
                {person.isMe ? ' (you)' : ''}
              </Text>
              {person.birthYear || person.location ? (
                <Text style={styles.memberListMeta} numberOfLines={1}>
                  {[person.birthYear ? `Born ${person.birthYear}` : null, person.location]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>
            {renderStar?.(person)}
            <PersonMenuButton person={person} onPress={onMenuPress} />
            <Ionicons name="chevron-forward" size={18} color={palette.textCoolMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
});

/**
 * 065: the Everyone tab on the viewer's OWN family -- the tree and the confirmed links merged
 * (`getEveryone`), a total, then "Close family" and "Other family". Both lists load or neither is
 * shown: a failure is an error with a retry, never a half list. A tree person keeps the ⋮ the old
 * Members rows had; a person who is only a link has no tree box, so no ⋮. Tapping any row opens
 * that person's journal (a link with no box opens it from the account id alone), and a person with
 * an account shows how many memories the viewer may see -- from one counts request, and never a
 * number if that request fails.
 */

/** The viewer's own word for a row's relationship, or "Relationship not set", or nothing. */
const relationOf = (item) => (item.notSet
  ? 'Relationship not set'
  : item.relationship ? capitalise(wordText(item.relationship)) : null);

const EveryoneRow = memo(({ item, count, offer, onChoose, onOpen, renderStar, onMenuPress, isViewer, selected }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const name = item.name?.trim() || 'Unknown';
  // The tree-shaped person the old Members rows handed on; only a tree box has one.
  const person = item.boxId
    ? { id: item.boxId, name, avatar: item.avatar, linkedUserId: item.userId, isMe: false }
    : null;
  const relation = relationOf(item);
  return (
    <TouchableOpacity
      testID={`everyone-row-${item.key}`}
      style={[styles.memberListRow, selected && [styles.memberRowSelected, { borderColor: palette.primary }]]}
      onPress={() => onOpen?.(item)}
      disabled={!person && !item.userId}
      activeOpacity={0.7}
      accessibilityState={selected ? { selected: true } : undefined}
    >
      <FamilyFace id={faceIdOf(item)} name={name} photo={item.avatar} size={MIN_FACE} ringColor={palette.primary} />
      <View style={styles.memberListIdentity}>
        <View style={styles.everyoneNameLine}>
          <Text style={styles.memberListName}>{name}</Text>
          {isViewer ? <Text testID="everyone-you" style={styles.youTag}>you</Text> : null}
        </View>
        {relation ? <Text style={styles.memberListMeta} numberOfLines={1}>{relation}</Text> : null}
        {item.note ? <Text style={styles.memberListMeta} numberOfLines={1}>{item.note}</Text> : null}
        {typeof count === 'number' ? (
          <Text style={styles.memberListMeta} numberOfLines={1}>{`${count} shared with you`}</Text>
        ) : null}
      </View>
      {offer ? (
        <TouchableOpacity
          testID={`family-offer-row-${item.userId}`}
          onPress={() => onChoose?.(offer)}
          accessibilityRole="button"
          accessibilityLabel={offer.count > 0 ? `${offer.count} to share, choose` : 'Choose memories to share'}
        >
          <Text style={styles.offerRowLink}>{offer.count > 0 ? `${offer.count} to share ›` : 'Choose ›'}</Text>
        </TouchableOpacity>
      ) : null}
      {person ? renderStar?.(person) : null}
      {person ? <PersonMenuButton person={person} onPress={onMenuPress} /> : null}
      {person || item.userId ? <Ionicons name="chevron-forward" size={18} color={palette.textCoolMuted} /> : null}
    </TouchableOpacity>
  );
});

/**
 * 066: who lacks older memories the viewer saved to Family. A failed read gives no offers (no card,
 * no count -- never a guess). `reload` reads them again.
 */
function useFamilyOffers(accessToken, reloadKey) {
  const [offers, setOffers] = useState([]);
  const [failed, setFailed] = useState(false); // the read could not be made: say so, never "nothing to share"
  const [again, setAgain] = useState(0);
  const pendingReloads = useRef([]);
  useEffect(() => {
    let alive = true;
    const settle = () => {
      const waiting = pendingReloads.current;
      pendingReloads.current = [];
      waiting.forEach((resolve) => resolve());
    };
    getFamilyOffers(accessToken)
      .then((found) => { if (alive) { setOffers(Array.isArray(found) ? found : []); setFailed(false); } })
      .catch(() => { if (alive) { setOffers([]); setFailed(true); } })
      .finally(() => { if (alive) settle(); });
    return () => { alive = false; };
  }, [accessToken, reloadKey, again]);
  // Reads again; resolves when that read is over (whether it worked or not).
  const reload = useCallback(() => new Promise((resolve) => {
    setAgain((n) => n + 1);
    pendingReloads.current.push(resolve);
  }), []);
  return [offers, reload, failed];
}

/**
 * 066 FR-001: the offer cards, on the Family screen above whichever tab is showing. A card stays
 * until Done, Close or No thanks so the result of sharing can be read; then the offers are read
 * again and the card starts afresh (a new `generation` is a new card).
 */
const FamilyOfferCards = memo(({ accessToken, offers, generations, hidden, reloadKey, onChoose, onDone }) => {
  const styles = useStyles();
  const [names, setNames] = useState({});
  const wanted = offers.filter((o) => o.count > 0 && !o.dismissed);
  const wantedKey = wanted.map((o) => o.personId).sort().join(',');
  useEffect(() => {
    if (!wantedKey) return undefined;
    let alive = true;
    getEveryone(accessToken)
      .then((rows) => {
        if (!alive) return;
        setNames(Object.fromEntries(rows.filter((r) => r.userId).map((r) => [r.userId, r])));
      })
      .catch(() => {}); // keep the names already known; a later reload or new person reads again
    return () => { alive = false; };
  }, [accessToken, wantedKey, reloadKey]);
  // A card that is busy or showing a result stays, with the offer it started from, until its own
  // Done/Close/OK -- whatever the offers read since say, and even if that read failed.
  const [engaged, setEngaged] = useState({});
  const engagedIds = Object.keys(engaged).filter((id) => engaged[id]);
  // Cards keep the order they first appeared in, so one finishing never moves another.
  const seen = useRef([]);
  [...wanted.map((o) => o.personId), ...engagedIds].forEach((id) => { if (!seen.current.includes(id)) seen.current.push(id); });
  const cards = [
    ...wanted.filter((o) => !engaged[o.personId]),
    ...engagedIds.map((id) => engaged[id]),
  ].sort((a, b) => seen.current.indexOf(a.personId) - seen.current.indexOf(b.personId)).filter((o) => names[o.personId] && (engaged[o.personId] || !hidden[o.personId]));
  if (cards.length === 0) return null;
  return (
    <View style={styles.offerCards}>
      {cards.map((o) => {
        const person = names[o.personId];
        return (
          <FamilyOfferCard
            key={`offer-${o.personId}-${generations[o.personId] ?? 0}`}
            offer={o}
            name={firstNameOf(person.name?.trim() || 'Unknown')}
            accessToken={accessToken}
            onChoose={(offer) => onChoose?.(offer, person)}
            onShared={refreshLocalMemories}
            onEngaged={(snapshot) => setEngaged((e) => (
              (e[o.personId] ?? null) === snapshot || (snapshot && e[o.personId]) ? e : { ...e, [o.personId]: snapshot }
            ))}
            onDone={() => { setEngaged((e) => ({ ...e, [o.personId]: null })); onDone?.(o.personId); }}
          />
        );
      })}
    </View>
  );
});

const EveryoneView = memo(({ accessToken, treeVersion, reloadKey, offers, onChooseOffer, onOpen, renderStar, onMenuPress, onAddFamily, viewerId, selectedId }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const [state, setState] = useState({ status: 'loading', rows: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((s) => (s.status === 'ok' ? s : { status: 'loading', rows: [] }));
    getEveryone(accessToken)
      .then((rows) => { if (alive) setState({ status: 'ok', rows }); })
      .catch(() => { if (alive) setState({ status: 'error', rows: [] }); });
    return () => { alive = false; };
  }, [accessToken, treeVersion, attempt, reloadKey]);

  // Counts: ONE request for everyone with an account. A failure leaves `counts` empty, so no
  // number is shown rather than a wrong one; the list itself is unaffected.
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (state.status !== 'ok') return undefined;
    const accountIds = state.rows.map((r) => r.userId).filter(Boolean);
    setCounts({});
    if (accountIds.length === 0) return undefined;
    let alive = true;
    getMemoryCounts(accessToken, accountIds)
      .then((found) => { if (alive) setCounts(found || {}); })
      .catch(() => { if (alive) setCounts({}); });
    return () => { alive = false; };
  }, [accessToken, state]);

  // 066: the "N to share" on a row comes from the offers the screen read (none when that read failed).
  const offerFor = useCallback((userId) => offers.find(
    (o) => o.personId === userId && (o.count > 0 || o.otherCount > 0),
  ), [offers]);

  if (state.status !== 'ok') {
    const failed = state.status === 'error';
    return (
      <View style={styles.membersEmpty}>
        <Ionicons name={failed ? 'alert-circle-outline' : 'hourglass-outline'} size={34} color={palette.textCoolMuted} />
        <Text style={styles.membersEmptyTitle}>{failed ? "Couldn't load your family" : 'Loading your family…'}</Text>
        {failed && (
          <TouchableOpacity testID="everyone-retry" style={styles.retryButton} onPress={() => setAttempt((n) => n + 1)}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (state.rows.length === 0) {
    return (
      <View style={styles.membersEmpty}>
        <Ionicons name="people-outline" size={34} color={palette.textCoolMuted} />
        <Text style={styles.membersEmptyTitle}>No family yet</Text>
        <Text style={styles.membersEmptyHint}>When you and a relative confirm a link, they appear here.</Text>
        <TouchableOpacity testID="everyone-add-family" style={styles.retryButton} onPress={onAddFamily}>
          <Text style={styles.retryText}>Add a family member</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const groups = [
    ['Close family', state.rows.filter((r) => r.group === 'close')],
    ['Other family', state.rows.filter((r) => r.group !== 'close')],
  ].filter(([, rows]) => rows.length > 0);
  const total = state.rows.length;

  return (
    <ScrollView style={styles.listScrollView} contentContainerStyle={styles.clearOfFabs} showsVerticalScrollIndicator={false}>
      <View style={styles.membersContainer}>
        <Text style={styles.memberListMeta}>{total === 1 ? '1 person' : `${total} people`}</Text>
        {groups.map(([heading, rows]) => (
          <View key={heading} style={styles.everyoneGroup}>
            <Text style={styles.everyoneHeading}>{`${heading} · ${rows.length}`}</Text>
            {rows.map((item) => (
              <EveryoneRow
                key={item.key}
                item={item}
                count={item.userId ? counts[item.userId] : undefined}
                offer={item.userId ? offerFor(item.userId) : undefined}
                onChoose={(o) => onChooseOffer?.(o, item)}
                onOpen={onOpen}
                renderStar={renderStar}
                onMenuPress={onMenuPress}
                isViewer={viewerId != null && item.userId === viewerId}
                selected={selectedId != null && (item.boxId ?? item.userId) === selectedId}
              />
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
});

const ListView = memo(({ data, onFamilyPress, onMemberPress, renderStar, onMenuPress, readOnly, selectedId, visit }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const families = data?.families || [];
  // 078 FR-005: each couple coloured by its place among the List's couples, by the same rule as
  // Branch and as the web's List; a person on their own keeps their place but takes no colour.
  const households = useMemo(() => listHouseholdsOf(families, palette), [families, palette]);

  return (
    <ScrollView style={styles.listScrollView} contentContainerStyle={styles.clearOfFabs} showsVerticalScrollIndicator={false}>
      <View style={styles.listContainer}>
        {families.map((family, i) => (
          <ListFamilyCard
            key={family.id}
            family={family}
            household={households[i]}
            selectedId={selectedId}
            visit={visit}
            onFamilyPress={onFamilyPress}
            onMemberPress={onMemberPress}
            renderStar={renderStar}
            onMenuPress={onMenuPress}
            readOnly={readOnly}
          />
        ))}
      </View>
    </ScrollView>
  );
});

/**
 * Location FAB
 */
const LocationFAB = memo(({ onPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <TouchableOpacity testID="family-location-fab" style={styles.fab} onPress={onPress}>
      <Ionicons name="location" size={24} color={palette.onPrimary} />
    </TouchableOpacity>
  );
});

/**
 * Main FamilyScreen Component
 */
export default function FamilyScreen({ navigation, route }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { user, accessToken } = useAuth();
  const { branchData, listData, peopleData, unplacedData, truncated: ownTruncated, isLoading, error, refresh, clearTree } = useFamilyTree({ followChanges: route?.name !== 'FamilyOf' || route?.params?.userId == null });
  const waitingCount = useWaitingCount(accessToken, navigation); // 039 T041
  // 072 T024: the joins of the viewer's own family, for the notice and the person's menu row.
  // Never on somebody else's family; a failed read keeps what was shown last.
  const [joins, setJoins] = useState([]);
  const [offerGenerations, setOfferGenerations] = useState({}); // 066: per person
  const [offersHidden, setOffersHidden] = useState({}); // 066: people whose offers are being read again
  const [inviteOpen, setInviteOpen] = useState(false); // 039 T048
  const [linkOpen, setLinkOpen] = useState(false); // 039 T053: Send invitation's link mode

  // 027 R4: the card for the owner when the tree has no entry for them, built from the account.
  const standInOwner = useMemo(() => ({
    id: user?.id,
    name: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    avatar: user?.avatarUrl ?? null,
    birthYear: null,
    linkedUserId: user?.id,
    isMe: true,
    spouse: null,
    children: [],
    linksDown: false,
  }), [user?.id, user?.firstName, user?.lastName, user?.avatarUrl]);
  // 038 FR-012 (research R2): the chosen tab belongs to the Family tab's stack, not to one
  // screen, so that opening someone else's family -- and coming back -- keeps the tab the viewer
  // chose. Outside that stack (and with no provider over it) the hook keeps the tab in this
  // screen's own state, which is exactly what it did before.
  const { activeView, setActiveView } = useFamilyView();
  // 078 FR-004: the person last chosen on this screen -- marked, and their household kept open. Screen
  // state only: never stored, gone when the screen is.
  const [selectedId, setSelectedId] = useState(null);

  // Stars (028 US5, research R8): who may be starred, and the fail-closed rule, live in
  // useConnectionStars, shared with the Friends screen. Here a person is keyed by their account
  // (`linkedUserId`) -- a member without one gets no star -- and never on yourself (`isMe`).
  const starFor = useConnectionStars();
  const renderStar = useMemo(() => {
    if (!starFor) return undefined;
    return (person, style) => (
      person?.isMe ? null : starFor(person?.linkedUserId, person?.name, style)
    );
  }, [starFor]);

  // ---------------------------------------------------------------------------
  // `FamilyOf` mode (038 T013): this same component, rendering somebody else's family.
  // ---------------------------------------------------------------------------

  // Which route is being rendered decides the mode, not any state of this screen's own: the two
  // routes are registered in `FamilyStack` and a `FamilyOf` route always carries the `userId`
  // whose family it is (T012 pushes nothing else). A `FamilyOf` route without one cannot be
  // pushed; were it ever to be, the screen falls back to the viewer's own family rather than
  // showing a family it cannot identify.
  const familyOfUserId = route?.name === 'FamilyOf' ? route?.params?.userId ?? null : null;
  const isFamilyOf = familyOfUserId != null;

  // "Show X's family" couldn't be done (038 T012, FR-025, prototype cannot-check): a notice shown
  // in place of (never instead of) the family already on screen -- it is cleared, not replaced
  // by a different family, the moment a new attempt starts or one succeeds. In `FamilyOf` mode it
  // is also how a cold mount that could not load the family says so.
  const [familyNotice, setFamilyNotice] = useState(null);

  // The family being viewed lives in this screen's own state and nowhere else: not in
  // `useFamilyTree`'s AsyncStorage cache (which holds only the viewer's own family), not in any
  // other store (FR-007). It is gone the moment this screen is popped.
  const [familyOfTree, setFamilyOfTree] = useState(null);
  const [familyOfLoading, setFamilyOfLoading] = useState(isFamilyOf);
  const familyOfTreeRef = useRef(null);
  // 072: one counter for every read of the viewed family (cold mount and re-reads): only the newest answer counts.
  const familyOfReadSeq = useRef(0);

  useEffect(() => {
    if (!isFamilyOf) return undefined;
    // An effect torn down and set up again over a *mounted* screen (Fast Refresh) must not ask
    // for the tree a second time: the handoff was emptied by the first read, so the ref -- not
    // the handoff -- is what says "already loaded".
    if (familyOfTreeRef.current) return undefined;

    // The normal route in: T012 loaded the family before pushing, precisely so the viewer's own
    // family stayed on screen until a family they may actually see was in hand. Read exactly
    // once; nothing is re-requested for a family already loaded.
    const handed = takeFamilyOfData(familyOfUserId);
    if (handed?.status === 'ok') {
      familyOfTreeRef.current = handed;
      setFamilyOfTree(handed);
      setFamilyOfLoading(false);
      return undefined;
    }

    // A cold mount (nothing handed over) -- ask for it here instead. Fails closed exactly as
    // T012 does: the notice, and nothing of the person (FR-024, FR-025).
    let alive = true;
    const seq = ++familyOfReadSeq.current;
    setFamilyOfLoading(true);
    const failed = (status) => {
      if (!alive || seq !== familyOfReadSeq.current) return;
      setFamilyOfLoading(false);
      // No full member is in hand on a cold mount, so there is no gender to pass -- the
      // pronoun rule's own "their" fallback (research R4) applies exactly as it does when
      // `menuFor`'s advisory check has none either.
      setFamilyNotice({ name: firstNameOf(route?.params?.firstName), status: status ?? 'cannotCheck' });
    };
    getFamilyOf(accessToken, familyOfUserId, user?.id)
      .then((result) => {
        if (!alive || seq !== familyOfReadSeq.current) return;
        if (result?.status === 'ok') {
          familyOfTreeRef.current = result;
          setFamilyOfTree(result);
          setFamilyOfLoading(false);
          return;
        }
        failed(result?.status);
      })
      .catch(() => failed('cannotCheck'));

    return () => { alive = false; };
  }, [isFamilyOf, familyOfUserId, accessToken, user?.id, route?.params?.firstName]);

  // 072 (US1.4): a relationship accepted or removed re-reads the family being viewed too. A failed
  // read keeps what is shown (the offline rule).
  useEffect(() => {
    if (!isFamilyOf) return undefined;
    let alive = true;
    const unsubscribe = subscribeFamilyChangedDebounced(() => {
      const seq = ++familyOfReadSeq.current;
      getFamilyOf(accessToken, familyOfUserId, user?.id)
        .then((result) => {
          if (!alive || seq !== familyOfReadSeq.current) return;
          if (result?.status === 'ok') {
            familyOfTreeRef.current = result;
            setFamilyOfTree(result);
            setFamilyOfLoading(false);
            setFamilyNotice(null);
            return;
          }
          if (result?.status === 'private' || result?.status === 'notFound') {
            // Sharing fails closed: the viewer may no longer see this family, so stop drawing it.
            familyOfTreeRef.current = null;
            setFamilyOfTree(null);
            setFamilyOfLoading(false);
            setFamilyNotice({ name: firstNameOf(route?.params?.firstName), status: result.status });
            return;
          }
          // Could not check (offline): keep the tree shown last; with none in hand, say so.
          if (!familyOfTreeRef.current) {
            setFamilyOfLoading(false);
            setFamilyNotice({ name: firstNameOf(route?.params?.firstName), status: 'cannotCheck' });
          }
        })
        .catch(() => {});
    });
    return () => { alive = false; unsubscribe(); };
  }, [isFamilyOf, familyOfUserId, accessToken, user?.id, route?.params?.firstName]);

  // Whose family this is, for the bar and for the notice: the name the server gave, else the one
  // the push carried.
  const familyOfFirstName = firstNameOf(familyOfTree?.ownerName || route?.params?.firstName);

  // The bar's Back label (038 T015, FR-010): plain "← Back" one step deep (today's behaviour,
  // unchanged), naming the PREVIOUS `FamilyOf`'s first name at two or more steps. Found from THIS
  // screen's own position in the stack -- by its route `key`, not by the navigator's current top
  // index -- because every `FamilyOf` screen along the way stays mounted (native stack, T008) and
  // each one must describe where ITS OWN Back goes, not where the stack's top screen's does.
  // `navigation.getState` is absent on a bare stand-in (screen-level tests, no real stack), so
  // this falls back to `undefined` ("← Back") exactly as it did before this task.
  const stackRoutes = navigation?.getState?.()?.routes;
  const ownRouteIndex = stackRoutes?.findIndex((r) => r.key === route?.key) ?? -1;
  const previousRoute = ownRouteIndex > 0 ? stackRoutes[ownRouteIndex - 1] : undefined;
  const backLabel = previousRoute?.name === 'FamilyOf'
    ? firstNameOf(previousRoute.params?.firstName)
    : undefined;

  // The tree owner's account id (038 T014, FR-014, research R8): the one extra thing a tap sends
  // on in `FamilyOf` mode, so `FamilySummary`/`PersonJournal` can ask the server to resolve the
  // tap against *this* tree rather than the viewer's own. `undefined` at `FamilyHome`, and until
  // the tree has actually loaded here -- which is fine, because nothing is tappable before then
  // (`familyOfReady` below gates every card and row). Spread with `treeOwnerIdParam` rather than
  // handed over bare, so a `FamilyHome` tap's params carry no `treeOwnerId` key at all (FR-027) --
  // not even one holding `undefined`, which `navigation.navigate` would still record on the route.
  const treeOwnerId = isFamilyOf ? familyOfTree?.ownerUserId ?? undefined : undefined;
  const treeOwnerIdParam = treeOwnerId != null ? { treeOwnerId } : undefined;

  // Until the family is in hand there is nothing honest to draw: a tab drawn from no data would
  // say "No family recorded yet" about a family nobody has managed to read yet.
  const familyOfReady = !isFamilyOf || !!familyOfTree;
  const branchSource = isFamilyOf ? familyOfTree?.branch : branchData;
  const listSource = isFamilyOf ? familyOfTree?.list : listData;
  const peopleSource = isFamilyOf ? familyOfTree?.people : peopleData;
  // 078 final review (P2): every placed person's birth year, from the people already loaded.
  const birthYears = useMemo(() => new Map((peopleSource?.people || [])
    .filter((p) => p?.id != null && p.birthYear != null)
    .map((p) => [p.id, p.birthYear])), [peopleSource]);
  // 072: "Of whom?" on the add page is filled from what is already in hand, never from a read of its own.
  const peopleForAdd = useMemo(
    () => (peopleData?.people ?? []).map((p) => ({ id: p.id, name: p.name, isMe: p.isMe === true })), [peopleData],
  );

  // The ⋮ sheet (038 T011, FR-001/FR-006): who it is open for, and the advisory access check
  // for an account holder, fed into `menuFor` once it resolves.
  const [menuPerson, setMenuPerson] = useState(null);
  useEffect(() => {
    if (route?.name === 'FamilyOf') return undefined;
    let alive = true;
    const settle = () => {
      // A join the person just undid or kept goes at once, even if this re-read cannot reach the server.
      const settled = settledJoinIds();
      setJoins((list) => list
        .filter((j) => settled.get(j.id) !== 'undone')
        .map((j) => (settled.get(j.id) === 'kept' && !j.kept ? { ...j, kept: true } : j)));
    };
    const fetchJoins = () => { getJoins(accessToken).then((list) => { if (alive) setJoins(list); }).catch(() => {}); };
    settle();
    fetchJoins();
    const stopSettle = subscribeFamilyChanged(settle);
    const stopFetch = subscribeFamilyChangedDebounced(fetchJoins); // one read for a burst of signals
    return () => { alive = false; stopSettle(); stopFetch(); };
  }, [route?.name, accessToken]);
  const joinOf = useCallback((person) => (!person ? null : joins.find((j) => (
    j.result?.id === person.id
    || (Array.isArray(person.joinedFrom) && person.joinedFrom.some((id) => id === j.keep?.id || id === j.absorbed?.id))
  )) ?? null), [joins]);
  const menuJoin = !isFamilyOf ? joinOf(menuPerson) : null;
  const [menuAccess, setMenuAccess] = useState(null);
  // 039 T056: the viewer's confirmed family link to the person, once found -- Change my word and Remove from family wait for it.
  const [menuLink, setMenuLink] = useState(null);
  const menuRequestRef = useRef(0);

  const handleMenuPress = useCallback((person) => {
    setMenuPerson(person);
    setMenuAccess(null);
    setMenuLink(null);
    const requestId = ++menuRequestRef.current;
    // Only an account holder has anything for `getFamilyAccess` to check (contract
    // `phone-screens.md`); a tree-only relative gets "View details" with no check at all.
    if (person?.linkedUserId) {
      getFamilyAccess(accessToken, person.linkedUserId).then((result) => {
        // A second tap (or a close) before this resolves must not stamp a stale answer onto
        // whoever the sheet is open for now.
        if (menuRequestRef.current === requestId) {
          setMenuAccess(result);
        }
      });
      // A link that cannot be read offers neither word row (never a guess); the rest of the menu is unaffected.
      Promise.resolve()
        .then(() => findFamilyLink(person.linkedUserId, accessToken))
        .then((link) => {
          if (menuRequestRef.current === requestId && link?.id) setMenuLink(link);
        })
        .catch(() => {});
    }
  }, [accessToken]);

  const handleMenuClose = useCallback(() => {
    setMenuPerson(null);
    setMenuAccess(null);
    setMenuLink(null);
  }, []);

  // The full tree-only shape for whoever the sheet is open for, in `FamilyOf` mode only
  // (`familyOfTree.members`, from `getFamilyOf`) -- `menuRows` reads it for `gender`, `menuDetails`
  // (T018, below) for `birthYear`/`deathYear`: neither rides along on the branch/list/members row
  // itself (`toBranchData`/`toListData`/`toMembersData`, T003, carry a head's `birthYear` but
  // never a `deathYear`, and a spouse/child row carries neither at all).
  const menuFullMember = useMemo(() => (
    isFamilyOf ? familyOfTree?.members?.find((m) => m.id === menuPerson?.id) : null
  ), [isFamilyOf, familyOfTree?.members, menuPerson?.id]);

  const menuRows = useMemo(() => {
    if (!menuPerson) return [];
    const isSignedIn = Boolean(menuPerson.isMe);
    // The centre is whoever's family is on screen. On the viewer's own family that is the
    // signed-in person, so the two coincide exactly as before. In `FamilyOf` mode they differ:
    // the centre is the tree's owner, found by their account, and the signed-in viewer is just
    // somebody within that tree -- there is no "Show Salma's family" while already in it.
    const isCentre = isFamilyOf
      ? familyOfTree?.ownerUserId != null && menuPerson.linkedUserId === familyOfTree.ownerUserId
      : isSignedIn;
    // `menuPerson` is whichever branch/list/members row was tapped, and only one of those
    // (the Me tab's branch-card spouse, for its own "(husband)"/"(wife)" label) carries
    // `gender` -- a head, a branch/list child or a members-tab row never does (FamilyService's
    // `childrenOf`/`toMembersData` build them without it, having never needed it before).
    // Without it, `familyPrivateReason` (T006) falls back to "their" for exactly the people
    // this task is about -- Omar, a child in his parents' branch card. In `FamilyOf` mode the
    // full tree, gender included, is already in hand (`familyOfTree.members`, from
    // `getFamilyOf`) -- fill it in from there rather than lose the pronoun the rule asks for.
    const person = menuFullMember && menuPerson.gender == null
      ? { ...menuPerson, gender: menuFullMember.gender }
      : menuPerson;
    // 072 T015 (US7.5): only on the viewer's own family, only for a box they typed themselves.
    const canEdit = !isFamilyOf && menuPerson.addedByHand === true && !!user?.id && menuPerson.ownerId === user.id;
    // 072 T027 (US7.1): a box someone else typed -- a suggestion, never an edit.
    const canSuggest = !isFamilyOf && menuPerson.addedByHand === true && !!menuPerson.ownerId && menuPerson.ownerId !== user?.id;
    return menuFor({ person, isCentre, isSignedIn, access: menuAccess, link: menuLink, canEdit, canSuggest, joined: !!menuJoin });
  }, [menuPerson, menuAccess, menuLink, menuJoin, isFamilyOf, familyOfTree?.ownerUserId, menuFullMember, user?.id]);

  // 072 T027: "Suggest a correction" -- its own page, with the box's values now.
  const handleSuggestBox = useCallback(() => {
    const person = menuPerson;
    if (!person) return;
    handleMenuClose();
    navigation.navigate('SuggestCorrection', {
      box: {
        id: person.id,
        name: person.name,
        birthYear: person.birthYear ?? null,
        deathYear: person.deathYear ?? null,
        hasDied: person.hasDied === true || (person.deathYear ?? 0) > 0,
        addedByName: person.addedByName ?? null,
      },
    });
  }, [menuPerson, navigation, handleMenuClose]);

  // 072 T015: the same page as "Add a relative", in edit mode, filled from the box.
  const handleEditBox = useCallback(() => {
    const person = menuPerson;
    if (!person) return;
    handleMenuClose();
    navigation.navigate('AddRelative', {
      people: peopleForAdd,
      edit: {
        id: person.id,
        name: person.name,
        birthYear: person.birthYear ?? null,
        deathYear: person.deathYear ?? null,
        hasDied: person.hasDied === true || (person.deathYear ?? 0) > 0,
      },
    });
  }, [menuPerson, navigation, handleMenuClose, peopleForAdd]);

  // 072 T024 (US4.6): the person's way to "Joined into one person", for a kept join too.
  const handleOpenJoined = useCallback(() => {
    const join = menuJoin;
    handleMenuClose();
    if (join) navigation.navigate('JoinedIntoOne', { join });
  }, [menuJoin, navigation, handleMenuClose]);

  // T018 (FR-019): a no-account relative's "View details" content, carried into `PersonSheet`'s
  // `details` prop -- only for a person with no account (`menuFor` offers `viewDetails` on
  // exactly the same condition). "Recorded by" names the tree's owner: `familyOfFirstName` in
  // `FamilyOf` mode, else the signed-in viewer's own first name -- on their own family, everyone
  // in it is, by definition, who they recorded.
  const menuDetails = useMemo(() => {
    if (!menuPerson || menuPerson.linkedUserId) return undefined;
    return {
      birthYear: menuFullMember?.birthYear ?? menuPerson.birthYear ?? null,
      deathYear: menuFullMember?.deathYear ?? null,
      recordedByFirstName: isFamilyOf ? familyOfFirstName : firstNameOf(user?.firstName),
    };
  }, [menuPerson, menuFullMember, isFamilyOf, familyOfFirstName, user?.firstName]);

  // "Show X's family" (038 T012, FR-007/FR-024/FR-025, prototype cannot-check) -- `familyNotice`
  // is declared with the `FamilyOf` state above, which shares it.
  const handleShowFamily = useCallback(() => {
    const person = menuPerson;
    if (!person?.linkedUserId) return;
    const userId = person.linkedUserId;
    const first = firstNameOf(person.name);
    // Same gender fallback `menuRows` already applies (T011) -- the full tree, in `FamilyOf`
    // mode, carries it even when the tapped row itself didn't (038-Q3).
    const gender = menuFullMember && person.gender == null ? menuFullMember.gender : person.gender;
    // The sheet closes the moment the choice is made, same as every other row -- what happens
    // next (push, or the notice) is decided by the server's answer, never guessed from here.
    handleMenuClose();
    setFamilyNotice(null);

    // getFamilyOf runs FIRST, before any navigation (FR-007): the viewer's own family on screen
    // must not change until a result the viewer may actually see is in hand.
    getFamilyOf(accessToken, userId, user?.id)
      .then((result) => {
        if (result?.status === 'ok') {
          // Handed through the in-memory handoff, not navigation params (which stay small) and
          // not any persistent cache (FR-007) -- `FamilyOf` (T013) reads it exactly once.
          putFamilyOfData(userId, result);
          navigation.push('FamilyOf', { userId, firstName: first });
          return;
        }
        // `private`, `notFound`, `cannotCheck` -- fails closed (FR-024): stay here, and say the
        // real reason once it's known (FR-025, 038-Q2/038-Q3), leaving the family already on
        // screen exactly as it was.
        setFamilyNotice({ name: first, status: result?.status, gender });
      })
      .catch(() => {
        // A thrown fetch (offline, timeout) is `cannotCheck` by the same rule, whether or not
        // the service itself already caught it.
        setFamilyNotice({ name: first, status: 'cannotCheck', gender });
      });
  }, [menuPerson, accessToken, user?.id, navigation, handleMenuClose, menuFullMember]);

  // "View profile" (038 T021, FR-016): opens the read-only PersonProfile screen, a root-stack
  // screen above the tabs (T008/T020). `menuFor` offers a `viewProfile` row only to an account
  // holder (`hasAccount` in personMenuRules.js), so `menuPerson.linkedUserId` is always set here
  // -- the REAL account id, not the tree-node `menuPerson.id` (familyTapRouting.js's own
  // comments already warn that sending a tree-node id to the server in place of an account id
  // silently answers about the wrong person). The sheet closes the moment the choice is made,
  // same as handleShowFamily. Nothing else about this screen's own state is touched: `from`
  // ('Family' whether this is `FamilyHome` or `FamilyOf`) only decides the back pill's words on
  // the pushed screen, and a plain `navigation.goBack()` -- from its "← Back" or the phone's own
  // Back -- pops it, landing back here with whatever this screen's own state already was
  // (FamilyOf's handed-over tree and FamilyViewContext's chosen tab included), because neither
  // is disturbed by pushing another screen on top.
  const handleViewProfile = useCallback(() => {
    const person = menuPerson;
    if (!person?.linkedUserId) return;
    handleMenuClose();
    navigation.navigate('PersonProfile', {
      userId: person.linkedUserId,
      // First name only -- PersonProfileScreen's pre-load failure Notice renders this as
      // "Can't show ${name}'s profile right now" (FR-025 / phone-screens.md's wording
      // contract), and every sibling failure notice in this feature uses the first name.
      // `person.name` is the full name; `firstNameOf` is the same helper used above for
      // "Show X's family" and its own failure notice.
      name: firstNameOf(person.name),
      from: 'Family',
    });
  }, [menuPerson, navigation, handleMenuClose]);

  // Block (039 T034, FR-022): offered only for a person with an account (`menuFor`). The sheet
  // closes, the confirmation opens on the REAL account id (`linkedUserId`, never the tree-node
  // id), and a confirmed block reads the family again -- it ends any link between the two.
  const [blockTarget, setBlockTarget] = useState(null);
  const handleBlock = useCallback(() => {
    const person = menuPerson;
    if (!person?.linkedUserId) return;
    handleMenuClose();
    setBlockTarget({ userId: person.linkedUserId, name: person.name, avatar: person.avatar });
  }, [menuPerson, handleMenuClose]);
  const handleBlockClose = useCallback(() => setBlockTarget(null), []);

  // Change my word (039 T056, FR-015): the sheet closes and the word sheet opens on the confirmed link.
  const [wordTarget, setWordTarget] = useState(null);
  const handleChangeWord = useCallback(() => {
    const person = menuPerson;
    if (!person || !menuLink?.id) return;
    handleMenuClose();
    setWordTarget({
      linkId: menuLink.id,
      name: person.name,
      avatar: person.avatar,
      pendingWord: proposedWordOf(menuLink),
    });
  }, [menuPerson, menuLink, handleMenuClose]);
  const handleWordClose = useCallback(() => setWordTarget(null), []);

  // 072 T018: "Place in the tree" on the unplaced card. A hand box opens the connection page; a person with an
  // account has no box to PATCH, so it goes to the word sheet on their link (or says the link was not found).
  const [linkMissing, setLinkMissing] = useState(false);
  const handlePlaceBox = useCallback((p) => navigation.navigate('AddRelative', { place: { id: p.id, name: p.name }, people: peopleForAdd }), [navigation, peopleForAdd]);
  const handlePlaceAccount = useCallback(async (p) => {
    setLinkMissing(false);
    let link = null;
    try { link = await findFamilyLink(p.linkedUserId, accessToken); } catch { /* treated as not found */ }
    if (!link?.id) { setLinkMissing(true); return; }
    setWordTarget({ linkId: link.id, name: p.name, avatar: p.avatar, pendingWord: proposedWordOf(link) });
  }, [accessToken]);

  // Remove (039 T056, 048 T025): the why sheet asks first; the other person is never told. A removal clears
  // the saved tree (FR-017) and the family is read again.
  const [removeTarget, setRemoveTarget] = useState(null);
  const handleRemove = useCallback(() => {
    const person = menuPerson;
    const linkId = menuLink?.id;
    if (!person || !linkId) return;
    handleMenuClose();
    setRemoveTarget({ linkId, name: person.name, avatar: person.avatar });
  }, [menuPerson, menuLink, handleMenuClose]);
  const handleRemoveWhy = useCallback(async (reason) => {
    const result = await deleteFamilyLink(accessToken, removeTarget.linkId, reason);
    await clearTree();
    refresh();
    return result;
  }, [accessToken, removeTarget, clearTree, refresh]);
  const handleRemoveClose = useCallback(() => setRemoveTarget(null), []);

  // Handle tapping head card - opens family journal (group)
  const handleFamilyPress = useCallback((head) => {
    console.log('Selected family:', head.name);
    setSelectedId(head?.id ?? null);

    // Tapping your own head card means "show me my whole immediate family," which is a
    // different view from the group journal: sections per person rather than one merged
    // stream, and scoped to spouse and children rather than whatever unit was tapped.
    // Every other branch keeps today's exact behaviour.
    if (routeForHeadTap(head) === 'FamilySummary') {
      navigation.navigate('FamilySummary', {
        memberId: summaryMemberId(head),
        title: head?.name ? familyNameOf(head.name) : undefined,
        ...treeOwnerIdParam,
      });
      return;
    }

    // Collect this family unit's other members (spouse, children), in today's order.
    // householdRouteParams combines them with the head and adds a real `userId` (or null)
    // to every person, so PersonJournal can tell an account from a tree-only relative.
    const otherMembers = [];
    if (head.spouse) {
      otherMembers.push(head.spouse);
    }
    if (head.children) {
      head.children.forEach(child => {
        otherMembers.push(child);
      });
    }

    // Navigate to PersonJournalScreen in group mode
    navigation.navigate('PersonJournal', { ...householdRouteParams(head, otherMembers), ...treeOwnerIdParam });
  }, [navigation, user?.id, treeOwnerIdParam]);

  // 027 FR-015: the Me tab's card tap. A lone owner's card opens only the owner's own journal;
  // every other card does what it always did. This lives here, NOT in handleFamilyPress, because
  // the List tab shares that handler and must not change (FR-021).
  // Guard: chain cards' `children` exclude people who already have a card (the owner included), so a chain
  // card must never take the group-mode household path; today every chain card has an `id` and goes to FamilySummary.
  const handleChainCardPress = useCallback((head) => {
    if (isOwnLoneCard(head)) {
      setSelectedId(head?.id ?? null);
      navigation.navigate('PersonJournal', { ...ownJournalRouteParams(head, user?.id), ...treeOwnerIdParam });
      return;
    }
    handleFamilyPress(head);
  }, [navigation, user?.id, handleFamilyPress, treeOwnerIdParam]);

  // Handle tapping spouse/children - opens individual journal
  const handleMemberPress = useCallback((member) => {
    console.log('Selected member:', member.name);
    setSelectedId(member?.id ?? null);
    // Navigate to PersonJournalScreen to view their individual journal. personRouteParams
    // adds a top-level `userId` (the real account id, or null) beside today's unchanged
    // `person`, so the screen can tell "no account" from "no memories". `treeOwnerIdParam`
    // (038 T014) rides along only in `FamilyOf` mode -- `undefined` at `FamilyHome`, so this
    // tap's params carry no `treeOwnerId` key there at all (FR-027).
    navigation.navigate('PersonJournal', { ...personRouteParams(member), ...treeOwnerIdParam });
  }, [navigation, treeOwnerIdParam]);

  // 065: tapping a row of Everyone. A person with no account is a tree box and opens as before; a
  // person with an account opens from the account id alone -- with or without a tree box -- and
  // carries what the screen and the later "Set relationship" need.
  // Coming back to this screen reloads Everyone (quietly, the list stays on screen): a word proposed on a
  // person's screen is then already on the row when that person is opened again.
  const [everyoneReload, setEveryoneReload] = useState(0);
  useEffect(() => {
    let left = false;
    const offBlur = navigation?.addListener?.('blur', () => { left = true; });
    const offFocus = navigation?.addListener?.('focus', () => {
      if (left) { left = false; setEveryoneReload((n) => n + 1); }
    });
    return () => { offBlur?.(); offFocus?.(); };
  }, [navigation]);

  const handleEveryonePress = useCallback((item) => {
    setSelectedId(item.boxId ?? item.userId ?? null);
    if (!item.userId) {
      if (item.boxId) {
        handleMemberPress({ id: item.boxId, name: item.name?.trim() || 'Unknown', avatar: item.avatar, linkedUserId: null, isMe: false });
      }
      return;
    }
    navigation.navigate('PersonJournal', {
      ...personRouteParams({ id: item.boxId ?? item.userId, name: item.name?.trim() || 'Unknown', avatar: item.avatar, linkedUserId: item.userId }),
      relationship: item.relationship ? capitalise(wordText(item.relationship)) : null,
      relationshipNotSet: item.notSet === true,
      notInTree: !item.boxId,
      linkId: item.linkId ?? null,
      canSetRelationship: item.canSetRelationship === true,
      proposedWord: item.proposedWord ?? null,
      ...treeOwnerIdParam,
    });
  }, [navigation, handleMemberPress, treeOwnerIdParam]);

  // 066: Choose, from the offer card or a person's row -- the Choose screen (T020) takes it from here.
  const [offers, reloadOffers, offersFailed] = useFamilyOffers(accessToken, everyoneReload);
  // Done, Close or OK on one person's card: that card alone starts afresh, and stays hidden until
  // the offers have been read again, so a stale offer is never shown (or acted on) meanwhile.
  const handleOfferDone = useCallback((personId) => {
    setOffersHidden((h) => ({ ...h, [personId]: true }));
    setOfferGenerations((g) => ({ ...g, [personId]: (g[personId] ?? 0) + 1 }));
    reloadOffers().then(() => setOffersHidden((h) => ({ ...h, [personId]: false })));
  }, [reloadOffers]);
  const handleChooseOffer = useCallback((offer, item) => {
    navigation.navigate('FamilyOffer', { personId: offer.personId, count: offer.count, name: firstNameOf(item?.name?.trim() || 'Unknown') });
  }, [navigation]);

  const handleLocationPress = useCallback(() => {
    console.log('Location FAB pressed');
    // TODO: Show family members on map
  }, []);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* 078 T039 (FR-011): the views the phone has, a soft segmented switch at the very top. */}
      <FamilyViewSwitch value={activeView} onChange={setActiveView} />

      {/* 078 T039 (FR-012): "Your Family" and its short line; the bell and the avatar as before.
          On somebody else's family the title is hidden, as on the web: it would be untrue there
          (FR-017), and the viewing bar below already names whose family it is. */}
      <View style={styles.header}>
        <View style={styles.headerTitles}>
          {!isFamilyOf && (
            <>
              <Text style={styles.headerTitle}>Your Family</Text>
              <Text style={styles.headerSubtitle}>Everyone you share your story with.</Text>
            </>
          )}
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity style={styles.headerIcon}>
            <Ionicons name="notifications-outline" size={24} color={palette.text} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <Image
              source={{ uri: user?.avatarUrl }}
              style={styles.headerAvatar}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 078 T039 (FR-012, SC-007): "Add a relative", "Requests" and "Invite family" together on one
          line, each doing exactly what it did (072 T015, 039 T041, 039 T048); never on somebody
          else's family (read-only). Nothing is clipped: a button shrinks and its words wrap
          rather than being cut off. */}
      {!isFamilyOf && (
        <View testID="family-actions" style={styles.actions}>
          <TouchableOpacity
            testID="add-relative-button"
            style={[styles.actionButton, styles.actionSoft]}
            accessibilityRole="button"
            accessibilityLabel="Add a relative"
            onPress={() => navigation.navigate('AddRelative', { people: peopleForAdd })}
          >
            <Text style={styles.actionSoftLabel}>Add a relative</Text>
          </TouchableOpacity>
          <RequestsBanner
            count={waitingCount}
            onPress={() => navigation.navigate('Requests')}
            style={[styles.actionButton, styles.actionSoft]}
            textStyle={styles.actionSoftLabel}
          />
          <InviteButton
            kind="family"
            onPress={() => setInviteOpen(true)}
            style={styles.actionButton}
            labelStyle={styles.actionLabel}
          />
        </View>
      )}

      {/* 066 FR-001: the offer cards, whichever tab is showing; never on somebody else's family. */}
      {!isFamilyOf && offersFailed && (
        <View testID="family-offers-failed" style={styles.offerCards}>
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              Couldn't check whether any family is missing memories you shared. Nothing was changed.
            </Text>
            <TouchableOpacity testID="family-offers-retry" style={styles.retryButton} onPress={reloadOffers} accessibilityRole="button" accessibilityLabel="Try again">
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
      {!isFamilyOf && (
        <FamilyOfferCards
          accessToken={accessToken}
          offers={offers}
          generations={offerGenerations}
          hidden={offersHidden}
          reloadKey={everyoneReload}
          onChoose={handleChooseOffer}
          onDone={handleOfferDone}
        />
      )}

      {/* 072 T024 (US4.3): one slim notice per join not yet kept; Look opens "Joined into one person". */}
      {!isFamilyOf && joins.filter((j) => j.kept === false).map((j) => (
        <View key={j.id} testID={`join-notice-${j.id}`} style={styles.joinNotice}>
          <Text style={styles.noticeText}>{`We joined 2 boxes for ${firstNameOf(j.result?.name ?? j.keep?.name)}.`}</Text>
          <TouchableOpacity
            testID={`join-notice-look-${j.id}`}
            accessibilityRole="button"
            accessibilityLabel="Look"
            onPress={() => navigation.navigate('JoinedIntoOne', { join: j })}
          >
            <Text style={styles.retryText}>Look</Text>
          </TouchableOpacity>
        </View>
      ))}

      {/* "Show X's family" couldn't be done (038 T012, FR-025, prototype cannot-check): the
          family below is unchanged -- this is the only thing that appears or disappears. */}
      {familyNotice && (
        <View testID="family-notice" style={styles.notice}>
          <Text style={styles.noticeText}>{familyNoticeText(familyNotice)}</Text>
        </View>
      )}

      {/* 072 R8: the walk stopped early; the rest is reached by choosing someone and showing their family. */}
      {(isFamilyOf ? familyOfTree?.truncated === true : ownTruncated === true) && (
        <View testID="family-truncated" style={styles.notice}>
          <Text style={styles.noticeText}>This family is bigger than what is shown here.</Text>
          {activeView !== 'members' && (
          <TouchableOpacity
            testID="family-truncated-show"
            style={styles.retryButton}
            onPress={() => setActiveView('members')}
            accessibilityRole="button"
            accessibilityLabel="Show someone's family"
          >
            <Text style={styles.retryText}>Show someone's family</Text>
          </TouchableOpacity>
          )}
        </View>
      )}

      {/* Whose family this is, under the tabs (038 T013, T010, T015, FR-009). One step in, Back
          is plain "← Back"; naming the family it returns to, after two or more steps, is
          `backLabel` above. */}
      {isFamilyOf && (
        <ViewingBar
          ownerFirstName={familyOfFirstName}
          sharedAs={familyOfTree?.sharedAs}
          backLabel={backLabel}
          onBack={() => navigation.goBack?.()}
          onHome={() => navigation.popToTop?.()}
        />
      )}

      {/* Somebody else's family, on its way (038 T013). Normally one frame, since T012 loads it
          before pushing; a cold mount is what makes it visible. */}
      {isFamilyOf && !familyOfTree && familyOfLoading && (
        <View style={styles.membersEmpty}>
          <Ionicons name="hourglass-outline" size={34} color={palette.textCoolMuted} />
          <Text style={styles.membersEmptyTitle}>{`Loading ${familyOfFirstName}'s family…`}</Text>
        </View>
      )}

      {/* Content */}
      {familyOfReady && activeView === 'me' && (
        <BranchView
          data={branchSource}
          onFamilyPress={handleChainCardPress}
          onMemberPress={handleMemberPress}
          renderStar={renderStar}
          isLoading={isFamilyOf ? false : isLoading}
          error={isFamilyOf ? null : error}
          onRetry={refresh}
          standInOwner={isFamilyOf ? null : standInOwner}
          onMenuPress={handleMenuPress}
          readOnly={isFamilyOf}
          accessToken={accessToken}
          selectedId={selectedId}
          visit={everyoneReload}
          birthYears={birthYears}
          footer={!isFamilyOf && (
            <>
              <UnplacedCard people={unplacedData} viewerId={user?.id} onPlace={handlePlaceBox} onPlaceAccount={handlePlaceAccount} />
              {linkMissing && (
                <Text testID="unplaced-link-missing" style={styles.membersEmptyHint}>
                  Their connection could not be found right now. Try again later.
                </Text>
              )}
            </>
          )}
        />
      )}
      {familyOfReady && activeView === 'list' && (
        <ListView
          data={listSource}
          onFamilyPress={handleFamilyPress}
          onMemberPress={handleMemberPress}
          renderStar={renderStar}
          onMenuPress={handleMenuPress}
          readOnly={isFamilyOf}
          selectedId={selectedId}
          visit={everyoneReload}
        />
      )}
      {familyOfReady && activeView === 'members' && (isFamilyOf ? (
        // Somebody else's family: a plain list of that tree's people (065) -- no groups, no
        // counts, none of the viewer's own links merged in.
        // handleMemberPress, deliberately: a row here is one person, never their
        // household. That distinction is the reason this view exists.
        <MembersView
          data={peopleSource}
          onMemberPress={handleMemberPress}
          isLoading={false}
          renderStar={renderStar}
          onMenuPress={handleMenuPress}
          readOnly
        />
      ) : (
        <EveryoneView
          accessToken={accessToken}
          treeVersion={peopleData}
          reloadKey={everyoneReload}
          offers={offers}
          onChooseOffer={handleChooseOffer}
          onOpen={handleEveryonePress}
          renderStar={renderStar}
          onMenuPress={handleMenuPress}
          onAddFamily={() => setInviteOpen(true)}
          viewerId={user?.id}
          selectedId={selectedId}
        />
      ))}

      {/* Location FAB */}
      <LocationFAB onPress={handleLocationPress} />

      {/* The ⋮ sheet (038 T011). onShowFamily is T012's wiring, onViewProfile is this task's
          (T021) -- both close the sheet and route elsewhere rather than drawing anything new
          inside it. `details` (T018, FR-019) feeds an enabled `viewDetails` row's own content,
          drawn inside the sheet itself. */}
      <PersonSheet
        visible={!!menuPerson}
        person={menuPerson}
        rows={menuRows}
        details={menuDetails}
        onShowFamily={handleShowFamily}
        onViewProfile={handleViewProfile}
        onBlock={handleBlock}
        onChangeWord={handleChangeWord}
        onRemove={handleRemove}
        onEdit={handleEditBox}
        onSuggest={handleSuggestBox}
        onJoined={handleOpenJoined}
        onClose={handleMenuClose}
      />
      <AddSomeoneSheet
        visible={inviteOpen}
        kind="family"
        accessToken={accessToken}
        senderName={senderNameOf(user)}
        onClose={() => setInviteOpen(false)}
        onSendInvitation={() => { setInviteOpen(false); setLinkOpen(true); }}
      />
      <InviteLinkSheet
        visible={linkOpen}
        kind="family"
        accessToken={accessToken}
        senderName={senderNameOf(user)}
        onClose={() => setLinkOpen(false)}
      />
      <ChangeWordSheet target={wordTarget} accessToken={accessToken} pending={wordTarget?.pendingWord ? { word: wordTarget.pendingWord } : null} onClose={handleWordClose} />
      <RemoveSheet
        visible={!!removeTarget}
        name={removeTarget?.name}
        avatar={removeTarget?.avatar}
        onRemove={handleRemoveWhy}
        onClose={handleRemoveClose}
      />
      <BlockPersonSheet
        target={blockTarget}
        accessToken={accessToken}
        onBlocked={refresh}
        onClose={handleBlockClose}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.fillLightPage,
  },

  // Header (078 T039, FR-012)
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerTitles: { flex: 1, paddingRight: 12 },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: p.text,
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 13,
    color: p.textMutedDeep,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // 078 T039 (SC-007): the three actions on one line at 390 wide. Each may shrink (its words wrap,
  // never clipped); sizes are kept small enough that at 390 they never need to.
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  actionButton: {
    flexShrink: 1,
    marginHorizontal: 0,
    marginBottom: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSoft: { backgroundColor: p.surface },
  actionSoftLabel: { fontSize: 13, fontWeight: '600', color: p.primaryText, textAlign: 'center' },
  actionLabel: { fontSize: 13, textAlign: 'center' },
  headerIcon: {
    padding: 4,
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: p.primary,
  },

  // "Show X's family" couldn't be done (038 T012, prototype cannot-check)
  notice: {
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: p.dangerTint,
    borderWidth: 1,
    borderColor: p.dangerEdgeSoft,
    borderRadius: 12,
    padding: 10,
  },
  // 072 T024: good news, not a failure: the informational tint.
  joinNotice: {
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: p.primaryTint,
    borderWidth: 1,
    borderColor: p.primaryTint,
    borderRadius: 12,
    padding: 10,
  },
  noticeText: {
    fontSize: 13,
    color: p.text,
  },

  // Branch View
  branchScrollView: {
    flex: 1,
  },
  // 078 final review (P1): the last row scrolls clear of the floating buttons.
  clearOfFabs: {
    paddingBottom: FAB_CLEARANCE,
  },
  branchTree: {
    padding: 16,
    paddingTop: 8,
  },

  captionText: {
    fontSize: 11,
    color: p.textMutedDeep, // 078 FR-019: 4.5:1 on every household tint; textGrey is 3:1
  },
  // 072 T021: the dashed "probably" box
  probableBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: p.textGrey,
  },
  probableBody: { flex: 1 },
  probableActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  probableIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: p.textGrey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handBadge: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: p.fillOnPanel,
  },
  handBadgeText: {
    fontSize: 11,
    color: p.textMutedDeep, // 078 FR-019: 4.5:1 on every household tint; textGrey is 3:1
  },

  // Vertical Connector (dashed line between households, 078: in the household colour)
  verticalConnector: {
    width: 0,
    height: 14,
    borderLeftWidth: 2,
    borderLeftColor: p.lineGrey,
    borderStyle: 'dashed',
    marginLeft: 34,
  },
  // 078: the space between a face and the name beside it
  faceGap: { marginRight: 10 },
  // 078: one household card and the line below it
  householdGap: {
    marginBottom: 12,
  },
  // 078 FR-003: the children hang on a line in the household colour
  branchLine: {
    marginLeft: 26,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: p.lineGrey,
  },
  // 078 FR-004: the person last chosen
  memberRowSelected: {
    backgroundColor: p.surface,
    borderWidth: 2,
    borderColor: p.primary,
    borderRadius: 12,
  },

  // Member Row
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  memberNameColumn: {
    flex: 1,
  },
  memberName: {
    fontSize: 13,
    fontWeight: '500',
    color: p.text,
  },
  roleLabel: {
    fontWeight: '400',
    color: p.textMutedDeep, // 078 FR-019: 4.5:1 on every household tint; textGrey is 3:1
    fontSize: 12,
  },

  // The ⋮ (038 T011, FR-001): beside every person but the signed-in one.
  menuButton: {
    width: 24,
    height: 24,
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Children Label
  childrenLabel: {
    fontSize: 12,
    color: p.textMutedDeep, // 078 FR-019: 4.5:1 on every household tint; textGrey is 3:1
    marginTop: 8,
    marginBottom: 4,
    marginLeft: 4,
  },

  // List View
  listScrollView: {
    flex: 1,
  },
  listContainer: {
    padding: 16,
    gap: 12,
  },
  // Members view
  membersContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  memberListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.linePaper,
  },
  everyoneGroup: { gap: 8, marginTop: 8 },
  everyoneHeading: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: p.primaryText,
  },
  everyoneNameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  youTag: {
    fontSize: 12,
    fontWeight: '600',
    color: p.primaryText,
  },
  memberListIdentity: {
    flex: 1,
  },
  memberListName: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textPaperDeep,
  },
  offerCards: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  offerRowLink: {
    fontSize: 13,
    color: p.primary,
    marginRight: 8,
  },
  memberListMeta: {
    marginTop: 2,
    fontSize: 12,
    color: p.textPaperMuted,
  },
  membersEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  membersEmptyTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '600',
    color: p.textMutedDeep,
  },
  membersEmptyHint: {
    marginTop: 6,
    fontSize: 13,
    color: p.textPaperMuted,
    textAlign: 'center',
  },
  // Try again, as PersonJournalScreen's CouldNotLoad draws it
  retryButton: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: p.primary,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.primaryText,
  },
  listCard: {
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.lineGrey,
    padding: 10,
    marginBottom: 12,
  },
  listCardMe: {
    borderColor: p.primary,
  },
  listMemberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  listMemberName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: p.text,
  },
  chevronButton: {
    padding: 4,
    marginRight: 8,
  },
  listChildrenSection: {
    marginLeft: 16,
    marginTop: 4,
  },
  listChildrenLabel: {
    fontSize: 12,
    color: p.textMutedDeep, // 078 FR-019: 4.5:1 on every household tint; textGrey is 3:1
    marginBottom: 4,
    marginLeft: 4,
  },

  // FAB
  // bottom: 92 = 20 (this FAB's original clearance) + 56 (CaptureFab's height) + 16 (gap)
  // -- CaptureFab now sits at every tab's fixed bottom-right spot (FR-001), so this one
  // moves up to stay clear of it rather than being covered (013 fix round 1).
  fab: {
    position: 'absolute',
    bottom: FAB_BOTTOM,
    right: 20,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: p.orangeFill,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: p.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
}));

