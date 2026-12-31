import React, {
  useMemo, useState, useEffect, useRef,
} from 'react';
import { DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { View, ActivityIndicator, StyleSheet, Animated, Platform } from 'react-native';

import { linkingConfig, useSavedEventLink } from './eventLink';

// Screen imports
import JournalScreen from '../screens/JournalScreen';
import PersonJournalScreen from '../screens/PersonJournalScreen';
import FamilySummaryScreen from '../screens/FamilySummaryScreen';
import FamilyOfferScreen from '../screens/FamilyOfferScreen';
import PlacesScreen from '../screens/PlacesScreen';
import TimelineScreen from '../screens/TimelineScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SettingsScreen from '../screens/SettingsScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
// 074 T056/T058: Settings, Account group, "Two-step sign-in" -- turn on, manage (turn off / new
// spare codes), and the shared spare-codes display both flows hand off to.
import SecondStepSetupScreen from '../screens/SecondStepSetupScreen';
import SecondStepManageScreen from '../screens/SecondStepManageScreen';
import SpareCodesScreen from '../screens/SpareCodesScreen';
// 074 T059/T060: Settings, Account group, "Download my memories" (US3).
import DownloadMemoriesScreen from '../screens/DownloadMemoriesScreen';
import HelpScreen from '../screens/HelpScreen';
import RequestsScreen from '../screens/RequestsScreen';
import BlockedPeopleScreen from '../screens/BlockedPeopleScreen';
import DeleteAccountScreen from '../screens/DeleteAccountScreen';
import ImportScreen from '../screens/ImportScreen';
// 080 (T029): the full-page chooser that "Choose photos" on the Import screen opens.
import ChoosePhotosScreen from '../screens/ChoosePhotosScreen';
import PeopleScreen from '../screens/PeopleScreen';
import FacePersonScreen from '../screens/FacePersonScreen';
// 071 (T011): Settings, Sharing section, "Groups" -- the list and the one edit screen.
import GroupsScreen from '../screens/GroupsScreen';
import GroupEditScreen from '../screens/GroupEditScreen';
// 075: the full-screen picture chooser, opened by Change picture on the Edit group screen.
import GroupPictureScreen from '../screens/GroupPictureScreen';
// 073 T012: Settings' new "Journal look" row opens this. The real screen is T013's
// (specs/073-journal-looks); until it lands this import resolves to T012's placeholder
// (JournalLookScreen.js), which only exists so this file compiles and the row has somewhere
// real to land -- T013 replaces the file's contents, not this import or the route below.
import JournalLookScreen from '../screens/JournalLookScreen';
// 082 T012: Settings' "Screen styles" row opens this (the Places screen style).
import ScreenStylesScreen from '../screens/ScreenStylesScreen';
// 068 T036: the closed journal's Share-photos flow -- one route, three internal steps.
import SharePhotosScreen from '../screens/SharePhotosScreen';
import UndatedPhotosScreen from '../screens/UndatedPhotosScreen';
import StoryBacklogScreen from '../screens/StoryBacklogScreen';
import LoginScreen from '../screens/LoginScreen';
import AccountDeletionDoneScreen from '../screens/AccountDeletionDoneScreen';
import InterviewModeScreen from '../screens/InterviewModeScreen';
import EventsScreen from '../screens/EventsScreen';
import EventDetailScreen from '../screens/EventDetailScreen';
import EventFormScreen from '../screens/EventFormScreen';
import EventGuestsScreen from '../screens/EventGuestsScreen';
import EventMemoriesScreen from '../screens/EventMemoriesScreen';
import AddEventMemoryScreen from '../screens/AddEventMemoryScreen';
import CaptureScreen from '../screens/capture/CaptureScreen';
import PersonProfileScreen from '../screens/PersonProfileScreen';
import MyPrivacyScreen from '../screens/MyPrivacyScreen';
// 053 T015: the shared add/answer screen -- "I was here too" (PlacesScreen) and, later, Answer
// (T011) and Record a story (T016) all open it.
import PlaceMemoryScreen from '../screens/PlaceMemoryScreen';
import CaptureFab from '../components/capture/CaptureFab';

// The Family tab is a stack of its own (038 R1), not a single screen.
import FamilyStack from './FamilyStack';
// 084 T014: Home and Friends hold small stacks too, so a New screen's own pages open inside the tab.
import HomeStack from './HomeStack';
import FriendsStack from './FriendsStack';
import { withScreenStyle } from '../screenStyles/withScreenStyle';
import { useScreenStyle } from '../screenStyles/useScreenStyle';
import { getNewScreen } from '../screenStyles/registry';
import { useFrameColours } from '../screenStyles/frame/useFrameColours';
import { getFabVisible, onFabVisible } from '../screenStyles/journal/fabScroll';
import { NewTabBar } from '../screenStyles/frame/NewTabBar';

// Auth context
import { useAuth } from '../context/AuthContext';
import { useStaleLinkRefresh } from '../hooks/useStaleLinkRefresh';
// 054 (T019): the first-open privacy questions, held over the app while any is due.
import { PrivacyStatusProvider } from '../context/PrivacyStatusContext';
import { usePlaceRuleCheck } from '../hooks/usePlaceRuleCheck';
import PrivacyQuestionsGate from '../screens/PrivacyQuestions/PrivacyQuestionsGate';
// 074 (T061/T062, US4): the three-step welcome, held over the app once after a new account's
// first sign-in. Sits beside PrivacyQuestionsGate, gated behind it (plan.md: "welcome gate beside
// PrivacyQuestionsGate").
import WelcomeScreen from '../screens/WelcomeScreen';
// 074 T069 (US6, FR-018, SC-008): the "Show the welcome" replay Help asks for -- see
// welcomeReplayBridge.js's own doc comment, and WelcomeReplayGate below.
import { onWelcomeReplayRequested } from '../services/welcomeReplayBridge';
// 059: the look (White or Dark) and its palette.
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

/**
 * 084 T015: the add button on a tab whose screen has a New style (FR-008, US2 acceptance 2).
 * Classic: today's button. New: none -- except Journal, which keeps it in the frame's `strong`
 * colour. While the choice is still being read the screen draws nothing, and so does this, so
 * neither flashes. Mounted only when a New is registered for the screen, so a phone with nothing
 * to choose runs no extra hook.
 */
function StyledCaptureFab({ screen }) {
  // The screen beside it already fetches the choice on focus; this only reads and follows it.
  const style = useScreenStyle(screen, { fetch: false });
  if (style === null) return null;
  if (style === 'new') return screen === 'journal' ? <NewJournalCaptureFab /> : null;
  return <CaptureFab />;
}

/** 103 T012 (FR-014): the New Journal "+" slides down and fades while the list is scrolled down. */
const FAB_HIDDEN_SHIFT = 96;
const FAB_SLIDE_MS = 180;

function NewJournalCaptureFab() {
  const colours = useFrameColours();
  const [shown, setShown] = React.useState(getFabVisible);
  const progress = React.useRef(new Animated.Value(getFabVisible() ? 1 : 0)).current;
  React.useEffect(() => onFabVisible(setShown), []);
  React.useEffect(() => {
    Animated.timing(progress, {
      toValue: shown ? 1 : 0,
      duration: FAB_SLIDE_MS,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [shown, progress]);
  return (
    <Animated.View
      testID="capture-fab-slide"
      // The wrapper fills the scene so the button keeps its own place; it lets touches through
      // except while the button is away, when nothing in it takes one.
      pointerEvents={shown ? 'box-none' : 'none'}
      // While the button is away it is not there for screen readers either (as the inline badge).
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [FAB_HIDDEN_SHIFT, 0] }) }],
        },
      ]}
    >
      <CaptureFab color={colours.panel.strong} />
    </Animated.View>
  );
}

/**
 * Wraps a tab's screen with the capture FAB (FR-001). Defined once per screen, outside
 * `MainTabs`, so `Tab.Screen`'s `component` prop keeps the same identity across renders --
 * an inline wrapper recreated on every render of `MainTabs` would be a new component type
 * each time, and React would remount the tab (and lose its state) whenever `MainTabs`
 * re-rendered.
 *
 * 084 T015: `screen` names the screen-style id the tab shows; the button then follows that
 * screen's chosen style (see `StyledCaptureFab`). On Home, Family and Friends it covers the whole
 * tab, so it is hidden on every page of a New screen's stack too.
 */
function withCaptureFab(ScreenComponent, { fab = true, screen = null } = {}) {
  function TabScreenWithCaptureFab(props) {
    let button = null;
    if (fab) {
      button = screen && getNewScreen(screen) != null ? <StyledCaptureFab screen={screen} /> : <CaptureFab />;
    }
    return (
      <View style={styles.tabScreenContainer}>
        <ScreenComponent {...props} />
        {button}
      </View>
    );
  }
  TabScreenWithCaptureFab.displayName = `withCaptureFab(${ScreenComponent.displayName || ScreenComponent.name || 'Screen'})`;
  return TabScreenWithCaptureFab;
}

/**
 * 074 T069 (US6, FR-018, SC-008): the actual mount point for Help's "Show the welcome" replay --
 * the exact mirror of web's `WelcomeReplayHost.jsx` (074 T068). Renders nothing until
 * `HelpScreen.js` asks for it via `requestWelcomeReplay()` (`welcomeReplayBridge.js`); once asked,
 * mounts a second `WelcomeScreen` instance with `replay` set, beside the real one this file
 * already renders unconditionally while signed in. `replay` makes that instance skip `getStatus()`
 * and never call `welcome/done` (R17, built into `WelcomeScreen.js` itself since T062) -- this
 * gate only decides *when* a replay instance exists at all, never what it does once shown.
 * `onFinish` simply closes this gate again (Skip, or reaching the end of Start), the same contract
 * the real instance's own internal `status` state uses to hide itself.
 *
 * 074 T069 fix round 1 (review finding, Important 1): the real instance's own `status` starts at
 * `'checking'` and renders nothing until its `getStatus()` call resolves -- a window this gate
 * used to ignore entirely, since it only listened to the bridge. A replay requested in that
 * window (plausible: Settings -> Help is reachable before a brand-new account's first
 * `getStatus()` settles) used to mount a second overlay that, once the real one resolved
 * `pending: true`, ended up mounted *at the same time* as the real one -- two full-screen
 * overlays stacked, the replay painting on top, and dismissing it revealing the real one
 * underneath as an unprompted "second" welcome. Fixed by having `AppNavigatorBody` track the real
 * instance's own resolved `status` (via the new `onStatusChange` prop on `WelcomeScreen.js`) and
 * pass down whether it is still unresolved or currently shown (`realWelcomeActive`); this gate
 * simply no-ops the request while that is true, rather than opening and risking a collision. This
 * is the simple, defensible reading the review called out as acceptable: if the real welcome is
 * already showing (or about to), "Show the welcome" from Help is moot anyway -- the person is
 * either already looking at it or about to be. A due privacy question already no-ops this same
 * tap for a different, pre-existing reason: `WelcomeScreen.js`'s own `if (due.length > 0) return
 * null;` makes even a successfully-opened replay instance render nothing while a privacy question
 * is due, inherited here unchanged.
 */
function WelcomeReplayGate({ navigationRef, realWelcomeActive }) {
  const [open, setOpen] = useState(false);

  // The bridge listener below is registered once (empty deps) and must never close over a stale
  // `realWelcomeActive` value, so its current value is read through a ref kept in sync every
  // render rather than captured at subscribe time.
  const realWelcomeActiveRef = useRef(realWelcomeActive);
  useEffect(() => { realWelcomeActiveRef.current = realWelcomeActive; }, [realWelcomeActive]);

  useEffect(() => onWelcomeReplayRequested(() => {
    // No-op while the real instance is still resolving its own status, or is currently shown --
    // see this component's own doc comment above for why.
    if (!realWelcomeActiveRef.current) setOpen(true);
  }), []);

  if (!open) return null;

  return <WelcomeScreen navigationRef={navigationRef} replay onFinish={() => setOpen(false)} />;
}

// 084 T014: each screen that has a New style is drawn through `withScreenStyle` (Classic until a
// New is registered and chosen). Home and Friends hold `HomeStack` / `FriendsStack`; tab names are
// unchanged. Made once, at module level, so the components keep their identity.
const HomeTab = withCaptureFab(HomeStack, { screen: 'home' });
const JournalTab = withCaptureFab(withScreenStyle('journal', JournalScreen), { screen: 'journal' });
// The Family tab holds `FamilyStack` (`FamilyHome` + `FamilyOf`), so re-centring on somebody
// else's family pushes *inside* the tab: the phone's Back steps one family and the bottom tab bar
// stays visible (038 FR-010, FR-015, research R1).
const FamilyTab = withCaptureFab(FamilyStack, { screen: 'family' });
const FriendsTab = withCaptureFab(FriendsStack, { screen: 'friends' });
// 082 (FR-015): no add button on the Places tab (its top is one line); every other tab keeps it.
const PlacesTab = withCaptureFab(PlacesScreen, { fab: false });
const TimelineTab = withCaptureFab(withScreenStyle('timeline', TimelineScreen), { screen: 'timeline' });
// The root Events page (opened from every calendar button), Classic or New.
const EventsRoot = withScreenStyle('events', EventsScreen);

/**
 * 102 T022 (US5, FR-020, research R11): the screen-style id each tab shows. Places has no New
 * style, so it keeps today's bar.
 */
const TAB_SCREEN_IDS = Object.freeze({
  Home: 'home', Journal: 'journal', Family: 'family', Friends: 'friends', Timeline: 'timeline',
});

/**
 * 102 T022: the bottom bar follows the open screen's own style. `NewTabBar` when the focused tab's
 * screen is New; otherwise React Navigation's default `BottomTabBar` with today's options (exactly
 * what the navigator drew without a `tabBar`), also while the style is still being read (null).
 * Like `StyledCaptureFab`, it only reads the choice the screen itself fetches on focus.
 */
function ScreenStyledTabBar(props) {
  const { state } = props;
  const focused = state.routes[state.index];
  const style = useScreenStyle(TAB_SCREEN_IDS[focused?.name] ?? null, { fetch: false });
  if (style === 'new') return <NewTabBar {...props} />;
  return <BottomTabBar {...props} />;
}

const renderTabBar = (props) => <ScreenStyledTabBar {...props} />;

function MainTabs() {
  const { palette } = useLook();
  return (
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          switch (route.name) {
            case 'Home':
              iconName = focused ? 'home' : 'home-outline';
              break;
            case 'Journal':
              iconName = focused ? 'book' : 'book-outline';
              break;
            case 'Family':
              iconName = focused ? 'people' : 'people-outline';
              break;
            case 'Friends':
              iconName = focused ? 'person-add' : 'person-add-outline';
              break;
            case 'Places':
              iconName = focused ? 'map' : 'map-outline';
              break;
            case 'Timeline':
              iconName = focused ? 'git-branch' : 'git-branch-outline';
              break;
            default:
              iconName = 'ellipse';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: palette.brand,
        tabBarInactiveTintColor: palette.tabInactive,
        headerShown: false,
      })}
    >
      <Tab.Screen name="Home" component={HomeTab} />
      <Tab.Screen name="Journal" component={JournalTab} />
      <Tab.Screen name="Family" component={FamilyTab} />
      <Tab.Screen name="Friends" component={FriendsTab} />
      <Tab.Screen name="Places" component={PlacesTab} />
      <Tab.Screen name="Timeline" component={TimelineTab} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  return (
    <PrivacyStatusProvider>
      <AppNavigatorBody />
    </PrivacyStatusProvider>
  );
}

/**
 * 059: React Navigation's theme from the palette -- tab bar and header backgrounds, page
 * background, borders, text and tint. On White it is exactly `DefaultTheme`, which is what the
 * container drew before it was given a theme (the `nav*` roles hold DefaultTheme's values).
 */
export function navigationTheme(palette, look) {
  return {
    ...DefaultTheme,
    dark: look === 'dark',
    colors: {
      primary: palette.navPrimary,
      background: palette.navBackground,
      card: palette.navCard,
      text: palette.navText,
      border: palette.navBorder,
      notification: palette.navNotification,
    },
  };
}

function AppNavigatorBody() {
  const { isAuthenticated, isLoading, deletionScheduled } = useAuth();
  const { look, palette } = useLook();
  const lookStyles = useLookStyles();
  const theme = useMemo(() => navigationTheme(palette, look), [palette, look]);
  // Checks the phone's place while open, only if location is already allowed (054 T021).
  usePlaceRuleCheck();

  // 049 T015 (FR-007): after more than 20 hours in the background, remount every screen on the
  // route the person was on, so each fetches fresh picture links -- never while she is writing or
  // uploading (see useStaleLinkRefresh). The key remounts the container; initialState puts her back.
  const navigationRef = useNavigationContainerRef();
  const { navigationKey, initialState, onReady } = useStaleLinkRefresh({
    navigationRef,
    enabled: isAuthenticated,
  });

  // 074 T069 fix round 1: the real, permanently-mounted `WelcomeScreen` instance's own resolved
  // status ('checking' | 'shown' | 'hidden', `WelcomeScreen.js`), reported through the new
  // `onStatusChange` prop so `WelcomeReplayGate` can tell whether it is safe to open a second,
  // replay instance without ever having both visibly mounted at once. Starts at 'checking' --
  // the same value the real instance's own `status` state starts at -- so a replay requested
  // before the very first render settles is blocked by default, not let through by a guess.
  const [realWelcomeStatus, setRealWelcomeStatus] = useState('checking');
  const realWelcomeActive = realWelcomeStatus === 'checking' || realWelcomeStatus === 'shown';

  // 069 T061: an event link opened while signed out is kept and opened after sign-in.
  useSavedEventLink({ navigationRef, isAuthenticated, isLoading });

  // Show loading screen while checking auth status
  if (isLoading) {
    return (
      <View style={lookStyles.loadingContainer}>
        <ActivityIndicator size="large" color={palette.brand} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
    <NavigationContainer
      key={navigationKey}
      ref={navigationRef}
      initialState={initialState}
      onReady={onReady}
      theme={theme}
      linking={initialState ? undefined : linkingConfig}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {isAuthenticated ? (
          // Authenticated: Show main app
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen 
              name="Profile" 
              component={ProfileScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen 
              name="Settings" 
              component={SettingsScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="Requests"
              component={RequestsScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="BlockedPeople"
              component={BlockedPeopleScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="DeleteAccount"
              component={DeleteAccountScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 055 (T010): Settings, Account group, "Change password" -- change the signed-in
                person's password, or say how they sign in instead when there is no password. */}
            <Stack.Screen
              name="ChangePassword"
              component={ChangePasswordScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 055 (T011): Settings, About group, "Help" -- same seven questions and answers as
                the web Help page (FR-009). */}
            <Stack.Screen
              name="Help"
              component={HelpScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 074 (T056/T058): Settings, Account group, "Two-step sign-in" -- "Turn on" opens
                SecondStepSetup; "Make new spare codes"/"Turn off" both open SecondStepManage with
                {action}; both successful flows hand off to the shared SpareCodes. */}
            <Stack.Screen
              name="SecondStepSetup"
              component={SecondStepSetupScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="SecondStepManage"
              component={SecondStepManageScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="SpareCodes"
              component={SpareCodesScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 074 (T059/T060): Settings, Account group, "Download my memories" (US3) -- a real
                registered screen reached from a plain SettingsRow, like every sibling above. */}
            <Stack.Screen
              name="DownloadMemories"
              component={DownloadMemoriesScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 052 (T014): Settings, "Faces in your photos", and one person opened from it. */}
            <Stack.Screen
              name="People"
              component={PeopleScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="FacePerson"
              component={FacePersonScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 071 (T011): Settings, Sharing section, "Groups" -- list, then new / edit on one screen. */}
            <Stack.Screen
              name="Groups"
              component={GroupsScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="GroupEdit"
              component={GroupEditScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="GroupPicture"
              component={GroupPictureScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="Import"
              component={ImportScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="ChoosePhotos"
              component={ChoosePhotosScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 073 (T012): Settings, Appearance group, "Journal look" -- see the import comment
                above for why this currently points at a placeholder. */}
            <Stack.Screen
              name="JournalLook"
              component={JournalLookScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 082 (T012): Settings, Appearance group, "Screen styles". */}
            <Stack.Screen
              name="ScreenStyles"
              component={ScreenStylesScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/* 068 (T036, US1/US2.3): Journal -> Photos -> Share photos, opened by `PhotosSheet`. */}
            <Stack.Screen
              name="SharePhotos"
              component={SharePhotosScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/*
              * A standing workspace, not a step in an import (FR-013a) — somebody may date a
              * few today and the rest in a month, so it has its own route.
              */}
            <Stack.Screen
              name="UndatedPhotos"
              component={UndatedPhotosScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen 
              name="InterviewMode" 
              component={InterviewModeScreen}
              options={{
                presentation: 'fullScreenModal',
              }}
            />
            <Stack.Screen 
              name="PersonJournal" 
              component={PersonJournalScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="FamilyOffer"
              component={FamilyOfferScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="FamilySummary"
              component={FamilySummaryScreen}
              options={{
                presentation: 'card',
              }}
            />
            {/*
              * Somebody else's profile, and your own privacy settings (038). On the **root**
              * stack, above the tabs, because neither belongs to one tab: a profile is opened
              * from Family and from Friends alike, and ← Back returns to whichever it was.
              * `PersonProfile` is the real, read-only screen as of T020, and `MyPrivacy` is the
              * real screen as of T023/T024 -- this route's registration (T008) was the only
              * placeholder either one ever had (T026).
              */}
            <Stack.Screen
              name="PersonProfile"
              component={PersonProfileScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="MyPrivacy"
              component={MyPrivacyScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="Events"
              component={EventsRoot}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="EventDetail"
              component={EventDetailScreen}
              options={{
                presentation: 'card',
              }}
            />
            <Stack.Screen
              name="EventForm"
              component={EventFormScreen}
              options={{
                presentation: 'fullScreenModal',
              }}
            />
            {/* 069 T065: the full Invite guests page; the details screen opens it with `{ eventId, guests }`. */}
            <Stack.Screen name="EventGuests" component={EventGuestsScreen} options={{ presentation: 'card' }} />
            {/* 070 T050: the event's memories page and the full Add a memory page. */}
            <Stack.Screen name="EventMemories" component={EventMemoriesScreen} options={{ presentation: 'card' }} />
            <Stack.Screen name="AddEventMemory" component={AddEventMemoryScreen} options={{ presentation: 'card' }} />
            {/* 046: Memories still to write. Registered beside Capture so Capture's "Back to the
                list" finds it in its own navigator's route names. */}
            <Stack.Screen name="StoryBacklog" component={StoryBacklogScreen} />
            {/* 053 T015: "I was here too" (PlacesScreen.js) opens this with `{ place, year }`;
                T011 later adds `{ lockedPerson, answersRequestId }` for Answer. */}
            <Stack.Screen
              name="PlaceMemory"
              component={PlaceMemoryScreen}
              options={{
                presentation: 'fullScreenModal',
              }}
            />
            <Stack.Screen
              name="Capture"
              component={CaptureScreen}
              options={{
                presentation: 'fullScreenModal',
              }}
            />
          </>
        ) : deletionScheduled ? (
          // Feature 042 (FR-010): a deletion was just requested. Keep its date on screen until
          // the person dismisses it, even if the phone was signed out underneath the flow.
          <Stack.Screen
            name="AccountDeletionDone"
            component={AccountDeletionDoneScreen}
            options={{ gestureEnabled: false }}
          />
        ) : (
          // Not authenticated: Show login. 074 (T055, US2, fix round 1): the code step of a
          // two-step sign-in is rendered by `LoginScreen` itself, in its own place -- the same
          // pattern this screen already uses for `ForgotPasswordModal` -- rather than through a
          // separate route here, so there is nothing to register for it.
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{
              animationTypeForReplace: 'pop',
            }}
          />
        )}
      </Stack.Navigator>
    </NavigationContainer>
    {/* Over the app, not instead of it: navigation state underneath is kept, so after the last
        answer the person lands where they were going. Only when signed in and something is due. */}
    {isAuthenticated ? <PrivacyQuestionsGate /> : null}
    {/* 074 (T061/T062, US4): same "over the app" pattern, one line below -- WelcomeScreen itself
        reads usePrivacyStatus() and renders nothing while PrivacyQuestionsGate has something due,
        so the two never compete for the same frame. */}
    {isAuthenticated ? (
      <WelcomeScreen navigationRef={navigationRef} onStatusChange={setRealWelcomeStatus} />
    ) : null}
    {/* 074 T069 (US6, FR-018, SC-008): Help's "Show the welcome" replay -- a second instance,
        gated on the bridge rather than on authentication alone, so it only ever exists once
        actually asked for. See WelcomeReplayGate's own doc comment above -- `realWelcomeActive`
        (fix round 1) is what stops it ever being mounted at the same time as the real one. */}
    {isAuthenticated ? (
      <WelcomeReplayGate navigationRef={navigationRef} realWelcomeActive={realWelcomeActive} />
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabScreenContainer: {
    flex: 1,
  },
});

const useLookStyles = makeStyles((p) => ({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: p.surface,
  },
}));
