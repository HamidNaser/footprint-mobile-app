/**
 * SettingsScreen
 * 
 * Settings and privacy management:
 * - Storage mode toggle (Cloud Sync / WiFi Only / Local Only)
 * - Delete my account (opens DeleteAccountScreen)
 * - Sync status indicator
 * - Theme selection
 * - Notification settings
 */

import { BLOCKED_PEOPLE_TITLE, BLOCKED_PEOPLE_ROW_SUBTITLE } from '../components/requests/requestsWording';
import React, { useState, useEffect, useCallback, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import SettingsService, { StorageMode } from '../services/SettingsService';
import LocationService, { PermissionStatus } from '../services/LocationService';
import { SettingsApi, LOCATION_PRECISION_OPTIONS } from '../api';
// 074 T056/T058: the Account group's "Two-step sign-in" row reads its state from here.
import SecondStepApi from '../api/SecondStepApi';
import { useAuth } from '../context/AuthContext';
import { privacyPolicyUrl, termsUrl } from '../config/web.config';
import { useSync } from '../context';
import { useLook } from '../theme/LookProvider';
import { syncBadgeStatus, SyncBadgeStatus } from '../utils/syncStatus';
import { makeStyles } from '../theme/makeStyles';
import { hasAnyNewScreen } from '../screenStyles/registry';

/**
 * 098 (T013/T016, FR-006): the Settings row "Save where you are with each entry". The
 * sentence below is the same one FR-001's phone permission box text carries (see
 * `appConfig.location.test.js`, and `phone-v3.html`'s own draft wording for this row) --
 * kept here as a local constant for now, since the shared `tripLocationWording.js` module
 * the spec's research.md points both callers at is built by Task 15/T032, later in this
 * feature's sequence than this task. Self-review: hoist both of these into that module once
 * it lands, rather than duplicating the sentence a second time.
 */
const LOCATION_CAPTURE_TITLE = 'Save where you are with each entry';
const LOCATION_CAPTURE_SUBTITLE = 'Many features, like your trips and your Timeline, work best with it.';

/**
 * FR-003 / Acceptance Scenario 4: shown instead of the line above once the phone's own
 * permission has already been refused. The row never asks the system box again from here --
 * `LocationAskState.askOnce()` is itself the once-ever gate (098 Task 3), so this message is
 * purely informational.
 */
const LOCATION_CAPTURE_BLOCKED_SUBTITLE =
  "Location is blocked on this phone. Entries save with no place. To allow it, open this phone's own Settings and turn Location on for FootPrint.";

/** Human label for a precision radius (meters). `null` => Private. */
const precisionLabel = (meters) => {
  const opt = LOCATION_PRECISION_OPTIONS.find((o) => o.meters === (meters ?? null));
  return opt ? opt.label : 'City';
};

// Storage mode configuration
const STORAGE_MODE_CONFIG = {
  [StorageMode.CLOUD_SYNC]: {
    icon: 'cloud-done',
    title: 'Cloud Sync',
    subtitle: 'Sync whenever online',
    description: 'Your data is backed up to the cloud and synced across all devices.',
  },
  [StorageMode.WIFI_ONLY]: {
    icon: 'wifi',
    title: 'WiFi Only',
    subtitle: 'Sync only on WiFi',
    description: 'Saves mobile data. Syncs automatically when connected to WiFi.',
  },
  [StorageMode.LOCAL_ONLY]: {
    icon: 'phone-portrait-outline',
    title: 'Local Only',
    subtitle: 'Never sync to cloud',
    description: 'Data stays on this device only. Not backed up to cloud.',
    warning: 'Warning: Data will be lost if you lose your device.',
  },
};

// 059 T010: the two looks the phone offers, and nothing else (FR-009).
const LOOK_OPTIONS = [
  { look: 'white', icon: 'sunny', title: 'White' },
  { look: 'dark', icon: 'moon', title: 'Dark' },
];

/**
 * 074, whole-branch review fix (Important 3, FR-004): the "Two-step sign-in" row's second line
 * when it is on.
 *
 * `SecondStepApi.getStatus()` has returned `sparesLeft` since T053 and this screen has stored it
 * since T058, but nothing ever rendered it -- FR-004's "how many spare codes are left" reached
 * the browser and not the phone. The web's own `SecondStepBlock.jsx` shows it as part of that
 * row's hint ("You use an authenticator app. N spare codes left."); the count and its
 * singular/plural wording are taken from that file's `spareCodesLeftLabel` verbatim so the two
 * platforms say the same thing. Zero is still shown -- "0 spare codes left" is the one count
 * most worth saying out loud.
 *
 * A status with no `sparesLeft` at all (an older server, or a read that only resolved part of
 * the shape) falls back to the bare "On" this row said before, never "undefined spare codes
 * left".
 */
function secondStepOnSubtitle(sparesLeft) {
  if (typeof sparesLeft !== 'number' || !Number.isFinite(sparesLeft)) return 'On';
  return `On. ${sparesLeft} spare code${sparesLeft === 1 ? '' : 's'} left.`;
}

/**
 * Section header component
 */
const SectionHeader = memo(({ title, icon }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.sectionHeader}>
    {icon && <Ionicons name={icon} size={18} color={palette.textMuted} style={styles.sectionIcon} />}
    <Text style={styles.sectionTitle}>{title}</Text>
  </View>
);
});

SectionHeader.displayName = 'SectionHeader';

/**
 * Settings row component
 */
const SettingsRow = memo(({
  icon,
  iconColor: iconColorProp,
  title,
  subtitle,
  value,
  onPress,
  showChevron = true,
  rightComponent,
  danger = false,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const iconColor = iconColorProp === undefined ? palette.textMuted : iconColorProp;
  return (
  <TouchableOpacity
    style={styles.settingsRow}
    onPress={onPress}
    disabled={!onPress}
    activeOpacity={onPress ? 0.7 : 1}
  >
    {icon && (
      <View style={[styles.settingsIcon, { backgroundColor: iconColor + '20' }]}>
        <Ionicons name={icon} size={20} color={iconColor} />
      </View>
    )}
    <View style={styles.settingsContent}>
      <Text style={[styles.settingsTitle, danger && styles.dangerText]}>{title}</Text>
      {subtitle && <Text style={styles.settingsSubtitle}>{subtitle}</Text>}
    </View>
    {value && <Text style={styles.settingsValue}>{value}</Text>}
    {rightComponent}
    {showChevron && onPress && (
      <Ionicons name="chevron-forward" size={20} color={palette.iconFaint} />
    )}
  </TouchableOpacity>
);
});

SettingsRow.displayName = 'SettingsRow';

/**
 * Toggle row component
 */
const ToggleRow = memo(({ icon, iconColor, title, subtitle, value, onValueChange }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.settingsRow}>
    {icon && (
      <View style={[styles.settingsIcon, { backgroundColor: iconColor + '20' }]}>
        <Ionicons name={icon} size={20} color={iconColor} />
      </View>
    )}
    <View style={styles.settingsContent}>
      <Text style={styles.settingsTitle}>{title}</Text>
      {subtitle && <Text style={styles.settingsSubtitle}>{subtitle}</Text>}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: palette.line, true: palette.primary + '80' }}
      thumbColor={value ? palette.primary : palette.switchThumb}
    />
  </View>
);
});

ToggleRow.displayName = 'ToggleRow';

/**
 * Storage mode selector modal content
 */
const StorageModeSelector = memo(({ currentMode, onSelect, onClose }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.modalContent}>
    <View style={styles.modalHeader}>
      <Text style={styles.modalTitle}>Storage Mode</Text>
      <TouchableOpacity onPress={onClose}>
        <Ionicons name="close" size={24} color={palette.text} />
      </TouchableOpacity>
    </View>
    <Text style={styles.modalSubtitle}>
      Choose how your journal data is stored and synced
    </Text>
    
    {Object.entries(STORAGE_MODE_CONFIG).map(([mode, config]) => (
      <TouchableOpacity
        key={mode}
        style={[
          styles.modeOption,
          currentMode === mode && styles.modeOptionSelected,
        ]}
        onPress={() => onSelect(mode)}
      >
        <View style={[
          styles.modeIcon,
          { backgroundColor: currentMode === mode ? palette.primary : palette.background },
        ]}>
          <Ionicons
            name={config.icon}
            size={24}
            color={currentMode === mode ? palette.onPrimary : palette.textMuted}
          />
        </View>
        <View style={styles.modeContent}>
          <View style={styles.modeHeader}>
            <Text style={styles.modeTitle}>{config.title}</Text>
            {currentMode === mode && (
              <Ionicons name="checkmark-circle" size={20} color={palette.primaryText} />
            )}
          </View>
          <Text style={styles.modeSubtitle}>{config.subtitle}</Text>
          <Text style={styles.modeDescription}>{config.description}</Text>
          {config.warning && (
            <Text style={styles.modeWarning}>{config.warning}</Text>
          )}
        </View>
      </TouchableOpacity>
    ))}
  </View>
);
});

StorageModeSelector.displayName = 'StorageModeSelector';

/**
 * Location-precision selector modal content. Lets the user pick how precisely a
 * given audience (family or friends) sees the location attached to their entries.
 */
const PrecisionSelector = memo(({ title, currentMeters, onSelect, onClose }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.modalContent}>
    <View style={styles.modalHeader}>
      <Text style={styles.modalTitle}>{title}</Text>
      <TouchableOpacity onPress={onClose}>
        <Ionicons name="close" size={24} color={palette.text} />
      </TouchableOpacity>
    </View>
    <Text style={styles.modalSubtitle}>
      Choose how precisely they see the location on your entries
    </Text>

    {LOCATION_PRECISION_OPTIONS.map((opt) => {
      const selected = (currentMeters ?? null) === opt.meters;
      return (
        <TouchableOpacity
          key={opt.label}
          style={[styles.modeOption, selected && styles.modeOptionSelected]}
          onPress={() => onSelect(opt.meters)}
        >
          <View style={[
            styles.modeIcon,
            { backgroundColor: selected ? palette.primary : palette.background },
          ]}>
            <Ionicons
              name={opt.meters === null ? 'lock-closed' : 'location'}
              size={22}
              color={selected ? palette.onPrimary : palette.textMuted}
            />
          </View>
          <View style={styles.modeContent}>
            <View style={styles.modeHeader}>
              <Text style={styles.modeTitle}>{opt.label}</Text>
              {selected && (
                <Ionicons name="checkmark-circle" size={20} color={palette.primaryText} />
              )}
            </View>
            <Text style={styles.modeSubtitle}>{opt.hint}</Text>
          </View>
        </TouchableOpacity>
      );
    })}
  </View>
);
});

PrecisionSelector.displayName = 'PrecisionSelector';

/**
 * Sync status indicator
 */
const SyncStatusIndicator = memo(({ pendingCount, failedCount = 0, lastSyncStatus, isOnline }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const status = syncBadgeStatus({ pendingCount, failedCount, isOnline });
  let icon, color, text;

  if (status === SyncBadgeStatus.OFFLINE) {
    icon = 'cloud-offline';
    color = palette.textMuted;
    text = 'Offline';
  } else if (status === SyncBadgeStatus.FAILED) {
    // Ahead of the pending count: these will not clear on their own.
    icon = 'alert-circle';
    color = palette.danger;
    text = failedCount === 1 ? '1 not sent' : `${failedCount} not sent`;
  } else if (status === SyncBadgeStatus.PENDING) {
    icon = 'cloud-upload';
    color = palette.warning;
    text = `${pendingCount} pending`;
  } else {
    icon = 'cloud-done';
    color = palette.success;
    text = lastSyncStatus || 'Synced';
  }

  return (
    <View style={styles.syncStatus}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={[styles.syncText, { color }]}>{text}</Text>
    </View>
  );
});

SyncStatusIndicator.displayName = 'SyncStatusIndicator';

/**
 * Main SettingsScreen component
 */
export default function SettingsScreen({ navigation }) {
  const { look, setLook, palette } = useLook();
  const styles = useStyles();
  const { user, logout } = useAuth();

  // Queue depth is owned by the sync context, which reads it from the queue and keeps
  // it current as operations complete.
  const { pendingCount, failedCount, isSyncing, triggerSync } = useSync();

  /**
   * "Sync Now" was a no-op button -- it rendered, it depressed, and nothing happened.
   * `force` matters here: this is someone looking at a stalled queue and asking for it
   * to go now, which is exactly the case the throttle would otherwise swallow.
   */
  const handleSyncNow = useCallback(async () => {
    try {
      await triggerSync({ force: true });
    } catch (error) {
      console.error('[SettingsScreen] Manual sync failed:', error);
      Alert.alert('Sync failed', 'Could not sync right now. Please try again.');
    }
  }, [triggerSync]);

  // State
  const [storageMode, setStorageMode] = useState(StorageMode.CLOUD_SYNC);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [autoBackup, setAutoBackup] = useState(true);
  const [lastSyncStatus, setLastSyncStatus] = useState('');
  const [isOnline, setIsOnline] = useState(true);
  const [showStorageModal, setShowStorageModal] = useState(false);

  // Location privacy (per-audience precision)
  // On by default, and notifications off by default: seeing a suggestion when you go
  // looking is a different matter from being interrupted by one.
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [notifyAboutSuggestions, setNotifyAboutSuggestions] = useState(false);
  const [familyMeters, setFamilyMeters] = useState(100);
  const [friendsMeters, setFriendsMeters] = useState(5000);
  const [defaultLocationSharing, setDefaultLocationSharing] = useState('private');
  const [precisionAudience, setPrecisionAudience] = useState(null); // 'family' | 'friends' | null

  // 098 (T013/T016, FR-006): the Settings row "Save where you are with each entry". On by
  // default (Acceptance Scenario 7), same as `LocationAskState.isEnabled()`'s own default --
  // this is what the row shows before its own separate load (below) resolves.
  const [locationCaptureEnabled, setLocationCaptureEnabled] = useState(true);
  // FR-003 / Acceptance Scenario 4: the phone's own permission has been refused. Forces the
  // row to read as Off and swaps its subtitle, regardless of what the stored switch says.
  const [locationCaptureBlocked, setLocationCaptureBlocked] = useState(false);

  // 074 T056/T058: the Account group's "Two-step sign-in" row. `null` until the first read
  // resolves -- the row stays hidden rather than guess a state while it is unknown.
  const [secondStepStatus, setSecondStepStatus] = useState(null);

  /**
   * 074 T056/T058, review fix (Important 4): the two-step state, read on its own.
   *
   * Pulled out of `loadSettings` so it can also be re-read on focus. A failed read leaves
   * whatever was last known in place rather than clearing the row -- the row is hidden only
   * while the state has never been read at all, never because one later read failed.
   */
  const loadSecondStepStatus = useCallback(async () => {
    try {
      const status = await SecondStepApi.getStatus();
      setSecondStepStatus(status ?? null);
    } catch (error) {
      console.warn('[SettingsScreen] Could not load two-step sign-in status:', error?.message);
    }
  }, []);

  /**
   * Load settings on mount
   */
  useEffect(() => {
    loadSettings();
  }, []);

  /**
   * Whole-branch review fix (Important 4), reproduced live: the "Two-step sign-in" row went
   * stale after it was turned on or off.
   *
   * Settings pushes `SecondStepSetup`/`SecondStepManage` on top of itself; popping those back
   * does not remount Settings, so the mount-only read above never ran again and the row kept
   * saying "On" after two-step had just been turned off -- until the app was restarted.
   *
   * `navigation.addListener('focus', ...)` is this repo's own existing pattern for exactly this
   * (`EventDetailScreen.js:163`, `EventsScreen.js:93`), chosen over `useFocusEffect` because
   * this screen already takes `navigation` as a prop and does not otherwise depend on being
   * inside a navigator. Only the second-step status is re-read, not the whole of
   * `loadSettings`: nothing else on this screen is changed from another screen, so re-reading
   * storage mode, location precision and the suggestion switches on every focus would be work
   * for nothing.
   *
   * Optional-chained because many suites across this repo mount `SettingsScreen` with a bare
   * `{ goBack, navigate }` stand-in -- the screen must not require a real navigator to render.
   *
   * Known, deliberately-accepted gap (review fix): on the very first mount this read happens
   * TWICE. An earlier version of this comment claimed React Navigation does not fire `focus`
   * for a screen that is already focused when the listener is added -- that is false for the
   * initial focus-on-mount case, which fires after the effect has subscribed, so the mount read
   * above and a focus read both run. This repo's `EventsScreen.js` guards exactly this with a
   * `hasLeft` ref ("Only after the person has left once, so the first focus does not load
   * twice"), and that is the pattern to copy if this ever needs fixing. It is left unguarded
   * here because the cost is one extra idempotent `SecondStepApi.getStatus()` GET on mount and
   * nothing else: no write, no visible state change, and a failed read leaves the last-known
   * value in place.
   */
  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', loadSecondStepStatus);
    return typeof unsubscribe === 'function' ? unsubscribe : undefined;
  }, [navigation, loadSecondStepStatus]);

  /**
   * 098 (T013/T016, FR-006/FR-003): the Settings row's own two live reads -- whether capture
   * is switched on (`SettingsService`, backed by `LocationAskState`'s own switch, 098 Task 3)
   * and whether the phone's own permission has been refused
   * (`LocationService.checkPermissions()`), which forces the row to read as Off and swaps its
   * subtitle for the "blocked" message (Acceptance Scenario 4) regardless of what the stored
   * switch itself says.
   *
   * Loaded separately from `loadSettings`'s own `Promise.all`, the same way the location
   * precision and suggestion settings already are below -- so neither a storage nor a
   * permission-check failure ever blocks the rest of the screen, and leaves this row at its
   * own default (on, not blocked) on a failed read rather than guessing.
   */
  const loadLocationCaptureState = useCallback(async () => {
    try {
      const [enabled, permissions] = await Promise.all([
        SettingsService.isLocationCaptureEnabled(),
        LocationService.checkPermissions(),
      ]);
      setLocationCaptureEnabled(enabled !== false);
      setLocationCaptureBlocked(permissions?.foreground === PermissionStatus.DENIED);
    } catch (error) {
      console.warn('[SettingsScreen] Could not load location capture setting:', error?.message);
    }
  }, []);

  /**
   * Load all settings
   */
  const loadSettings = async () => {
    try {
      const [mode, notifications, backup, syncStatus] = await Promise.all([
        SettingsService.getStorageMode(),
        SettingsService.areNotificationsEnabled(),
        SettingsService.isAutoBackupEnabled(),
        SettingsService.getLastSyncStatus(),
      ]);

      setStorageMode(mode);
      setNotificationsEnabled(notifications);
      setAutoBackup(backup);
      setLastSyncStatus(syncStatus);
    } catch (error) {
      console.error('[SettingsScreen] Error loading settings:', error);
    }

    // Location privacy is served by the Hub API; load it separately so a network
    // failure here never blocks the rest of the settings screen.
    try {
      const location = await SettingsApi.getLocationSettings();
      if (location) {
        setFamilyMeters(location.familyLocationPrecisionMeters ?? 100);
        setFriendsMeters(location.friendsLocationPrecisionMeters ?? null);
        setDefaultLocationSharing(location.defaultLocationSharing ?? 'private');
      }
    } catch (error) {
      console.warn('[SettingsScreen] Could not load location settings:', error?.message);
    }

    // Same again for the suggestion switches: held on the server so this phone and the
    // browser cannot disagree, and loaded separately so a failure leaves the rest of the
    // screen usable.
    try {
      const suggestions = await SettingsApi.getSuggestionSettings();
      if (suggestions) {
        setShowSuggestions(suggestions.showSuggestions ?? true);
        setNotifyAboutSuggestions(suggestions.notifyAboutSuggestions ?? false);
      }
    } catch (error) {
      console.warn('[SettingsScreen] Could not load suggestion settings:', error?.message);
    }

    // 098 T013/T016: the location-capture row's own state, loaded the same separately-failing
    // way as the two blocks above.
    await loadLocationCaptureState();

    // 074 T056/T058: the two-step sign-in state, loaded the same separately-failing way -- a
    // failed read here leaves the row hidden rather than shown with a guessed state.
    await loadSecondStepStatus();
  };

  /**
   * Record a change to the suggestion switches.
   *
   * Moved immediately and corrected from whatever the server stored: a switch that waits
   * for a round trip before it moves feels broken, and this is the control somebody
   * reaches for when a suggestion has already upset them.
   */
  const handleSuggestionChange = useCallback(async (next) => {
    setShowSuggestions(next.showSuggestions);
    setNotifyAboutSuggestions(next.notifyAboutSuggestions);
    try {
      const saved = await SettingsApi.updateSuggestionSettings(next);
      if (saved) {
        setShowSuggestions(saved.showSuggestions);
        setNotifyAboutSuggestions(saved.notifyAboutSuggestions);
      }
    } catch (error) {
      console.warn('[SettingsScreen] Could not save suggestion settings:', error?.message);
      // Put the switch back rather than leave it showing a choice that was not stored.
      setShowSuggestions((v) => (next.showSuggestions === v ? !v : v));
      setNotifyAboutSuggestions((v) => (next.notifyAboutSuggestions === v ? !v : v));
    }
  }, []);

  /**
   * Persist a change to the per-audience location precision.
   */
  const handlePrecisionChange = useCallback(async (audience, meters) => {
    const nextFamily = audience === 'family' ? meters : familyMeters;
    const nextFriends = audience === 'friends' ? meters : friendsMeters;

    // Optimistic UI update.
    if (audience === 'family') setFamilyMeters(meters);
    else setFriendsMeters(meters);
    setPrecisionAudience(null);

    try {
      await SettingsApi.updateLocationSettings({
        defaultLocationSharing,
        familyLocationPrecisionMeters: nextFamily ?? 100,
        friendsLocationPrecisionMeters: nextFriends,
      });
    } catch (error) {
      console.error('[SettingsScreen] Error saving location settings:', error);
      // Roll back on failure.
      if (audience === 'family') setFamilyMeters(familyMeters);
      else setFriendsMeters(friendsMeters);
      Alert.alert('Could not save', 'Your location privacy change was not saved. Please try again.');
    }
  }, [familyMeters, friendsMeters, defaultLocationSharing]);

  /**
   * 098 (T013/T016, FR-006): handle the "Save where you are with each entry" row's toggle.
   *
   * Moved immediately, the same optimistic pattern as the suggestion switches above, and
   * rolled back if the save fails. `SettingsService.setLocationCaptureEnabled` carries the
   * value to `LocationAskState`'s own switch and `CaptureLocation.setCaptureEnabled`, and
   * asks the phone's own permission box once when turning on, if it never has been
   * (Acceptance Scenario 8) -- see that method's own doc comment.
   */
  const handleLocationCaptureToggle = useCallback(async (value) => {
    setLocationCaptureEnabled(value);
    try {
      await SettingsService.setLocationCaptureEnabled(value);
    } catch (error) {
      console.warn('[SettingsScreen] Could not save location capture setting:', error?.message);
      setLocationCaptureEnabled((v) => (value === v ? !v : v));
    }
  }, []);

  /**
   * Handle storage mode change
   */
  const handleStorageModeChange = useCallback(async (mode) => {
    if (mode === StorageMode.LOCAL_ONLY) {
      Alert.alert(
        'Switch to Local Only?',
        'Your data will no longer sync to the cloud. Existing cloud data will remain, but new entries will only be stored on this device.\n\nYou can switch back anytime.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Switch',
            onPress: async () => {
              await SettingsService.setStorageMode(mode);
              setStorageMode(mode);
              setShowStorageModal(false);
            },
          },
        ]
      );
    } else {
      await SettingsService.setStorageMode(mode);
      setStorageMode(mode);
      setShowStorageModal(false);
    }
  }, []);

  /**
   * Handle notifications toggle
   */
  const handleNotificationsToggle = useCallback(async (value) => {
    await SettingsService.setNotificationsEnabled(value);
    setNotificationsEnabled(value);
  }, []);

  /**
   * Handle auto backup toggle
   */
  const handleAutoBackupToggle = useCallback(async (value) => {
    await SettingsService.setAutoBackupEnabled(value);
    setAutoBackup(value);
  }, []);

  /**
   * Handle logout
   */
  const handleLogout = useCallback(() => {
    const doLogout = async () => {
      await logout();
      // Auth state change swaps to the auth stack automatically; reset guarded
      // in case the 'Login' route isn't reachable from the current navigator.
      try {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      } catch {
        // ignore — the root navigator will render Login once logged out
      }
    };

    // React Native's Alert with buttons is a no-op on web (the onPress
    // callbacks never fire), so use the browser confirm dialog there.
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Log out? You will need to log in again to sync your data.')) {
        doLogout();
      }
      return;
    }

    Alert.alert(
      'Log Out?',
      'You will need to log in again to sync your data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: doLogout,
        },
      ]
    );
  }, [logout, navigation]);

  /**
   * Open privacy policy
   */
  const handlePrivacyPolicy = useCallback(() => {
    Linking.openURL(privacyPolicyUrl());
  }, []);

  /**
   * Open terms of service
   */
  const handleTermsOfService = useCallback(() => {
    Linking.openURL(termsUrl());
  }, []);

  const storageModeConfig = STORAGE_MODE_CONFIG[storageMode];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Sync Status */}
        {storageMode !== StorageMode.LOCAL_ONLY && (
          <View style={styles.syncStatusCard}>
            <SyncStatusIndicator
              pendingCount={pendingCount}
              failedCount={failedCount}
              lastSyncStatus={lastSyncStatus}
              isOnline={isOnline}
            />
            <TouchableOpacity
              style={styles.syncButton}
              onPress={handleSyncNow}
              disabled={isSyncing}
            >
              <Text style={styles.syncButtonText}>
                {isSyncing ? 'Syncing…' : 'Sync Now'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Photographs. First, because it is the only thing on this screen somebody
            comes here to *do* — and it mirrors where the web client puts it. */}
        <SectionHeader title="PHOTOGRAPHS" icon="images" />
        <View style={styles.section}>
          <SettingsRow
            icon="images"
            iconColor={palette.primaryText}
            title="Import photos"
            subtitle="Group your camera roll into entries"
            onPress={() => navigation.navigate('Import')}
          />
          {/* 052 (T014): the way to the people found in the photographs. */}
          <SettingsRow
            icon="people-outline"
            iconColor={palette.primaryText}
            title="Faces in your photos"
            subtitle="Find, name and look through the people in your photos"
            onPress={() => navigation.navigate('People')}
          />
          {/*
            * The import tells somebody photographs are "waiting for a date"; with no way through
            * to the place that supplies one, that sentence is a dead end (FR-013a).
            */}
          <SettingsRow
            icon="calendar-outline"
            iconColor={palette.primaryText}
            title="Waiting for a date"
            subtitle="Photographs the import could not date"
            onPress={() => navigation.navigate('UndatedPhotos')}
          />
          {/* 046 (FR-005): the way back to the list when the Home card is gone for good. */}
          <SettingsRow
            icon="create-outline"
            iconColor={palette.primaryText}
            title="Memories still to write"
            subtitle="Imported memories waiting for your words"
            onPress={() => navigation.navigate('StoryBacklog')}
          />
        </View>

        {/* 071 (FR-008): one row, Groups. No list of memories and who sees them on the phone. */}
        <SectionHeader title="SHARING" icon="people" />
        <View style={styles.section}>
          <SettingsRow
            icon="people-circle-outline"
            iconColor={palette.primaryText}
            title="Groups"
            subtitle="Make groups of family and friends to share with"
            onPress={() => navigation.navigate('Groups')}
          />
        </View>

        {/* Storage & Privacy */}
        <SectionHeader title="STORAGE & PRIVACY" icon="shield-checkmark" />
        <View style={styles.section}>
          <SettingsRow
            icon={storageModeConfig.icon}
            iconColor={palette.primaryText}
            title="Storage Mode"
            subtitle={storageModeConfig.subtitle}
            onPress={() => setShowStorageModal(true)}
          />
          <SettingsRow
            icon="ban-outline"
            iconColor={palette.danger}
            title={BLOCKED_PEOPLE_TITLE}
            subtitle={BLOCKED_PEOPLE_ROW_SUBTITLE}
            onPress={() => navigation.navigate('BlockedPeople')}
          />
        </View>

        {/* Location Privacy */}
        <SectionHeader title="LOCATION PRIVACY" icon="location" />
        <View style={styles.section}>
          {/* 098 (T013/T016, FR-006): "Save where you are with each entry" -- the row that
              replaces the unused `CaptureLocation.setCaptureEnabled` code switch. Placed first
              in this section since it governs whether the two precision rows below have
              anything to apply to; its exact position is a styling call (not in the approved
              pictures -- see spec.md's own Assumptions). */}
          <ToggleRow
            icon="navigate-outline"
            iconColor={palette.primaryText}
            title={LOCATION_CAPTURE_TITLE}
            subtitle={locationCaptureBlocked ? LOCATION_CAPTURE_BLOCKED_SUBTITLE : LOCATION_CAPTURE_SUBTITLE}
            value={locationCaptureEnabled && !locationCaptureBlocked}
            onValueChange={handleLocationCaptureToggle}
          />
          <SettingsRow
            icon="people"
            iconColor={palette.success}
            title="Family sees"
            subtitle="How precisely family sees your locations"
            value={precisionLabel(familyMeters)}
            onPress={() => setPrecisionAudience('family')}
          />
          <SettingsRow
            icon="person-add"
            iconColor={palette.teal}
            title="Friends see"
            subtitle="How precisely friends see your locations"
            value={precisionLabel(friendsMeters)}
            onPress={() => setPrecisionAudience('friends')}
          />
        </View>

        {/* Suggested memories */}
        <SectionHeader title="SUGGESTED MEMORIES" icon="bulb" />
        <View style={styles.section}>
          <ToggleRow
            icon="bulb-outline"
            iconColor={palette.warning}
            title="Show suggested memories"
            subtitle="Days that might have mattered, on your timeline"
            value={showSuggestions}
            onValueChange={(value) =>
              handleSuggestionChange({
                showSuggestions: value,
                notifyAboutSuggestions: notifyAboutSuggestions,
              })
            }
          />
          <ToggleRow
            icon="notifications-outline"
            iconColor={palette.warning}
            title="Notify me about them"
            subtitle="Off by default. We will not interrupt you unless you ask us to"
            value={notifyAboutSuggestions}
            onValueChange={(value) =>
              handleSuggestionChange({
                showSuggestions: showSuggestions,
                notifyAboutSuggestions: value,
              })
            }
          />
        </View>

        {/* Appearance */}
        <SectionHeader title="APPEARANCE" icon="color-palette" />
        <View style={styles.section}>
          {LOOK_OPTIONS.map((option) => (
            <TouchableOpacity
              key={option.look}
              style={styles.settingsRow}
              onPress={() => setLook(option.look)}
              accessibilityRole="radio"
              accessibilityState={{ selected: look === option.look }}
              activeOpacity={0.7}
            >
              <View style={[styles.settingsIcon, { backgroundColor: palette.warning + '20' }]}>
                <Ionicons name={option.icon} size={20} color={palette.warning} />
              </View>
              <View style={styles.settingsContent}>
                <Text style={styles.settingsTitle}>{option.title}</Text>
              </View>
              {look === option.look && (
                <Ionicons name="checkmark-circle" size={20} color={palette.primaryText} />
              )}
            </TouchableOpacity>
          ))}
          {/* 073 T012 (FR-009, US3 AS1): under White and Dark -- opens the full "Journal look"
              screen (T013), with a live preview, Journal type, Background, Font, Text size and
              Text colour, saved only on Save. */}
          <SettingsRow
            icon="book-outline"
            iconColor={palette.warning}
            title="Journal look"
            subtitle="Journal type, background, font, size and colour"
            onPress={() => navigation.navigate('JournalLook')}
          />
          {/* 082 T012 (FR-001, SC-001): how the Places screen looks -- Classic, Tree or Cards.
              084 T020 (FR-004): once any screen has a New version, it is about every screen. */}
          <SettingsRow
            icon="albums-outline"
            iconColor={palette.warning}
            title="Screen styles"
            subtitle={hasAnyNewScreen() ? 'How your screens look' : 'How your Places screen looks'}
            onPress={() => navigation.navigate('ScreenStyles')}
          />
        </View>

        {/* Notifications */}
        <SectionHeader title="NOTIFICATIONS" icon="notifications" />
        <View style={styles.section}>
          <ToggleRow
            icon="notifications-outline"
            iconColor={palette.indigoIcon}
            title="Push Notifications"
            subtitle="Get notified about family updates"
            value={notificationsEnabled}
            onValueChange={handleNotificationsToggle}
          />
          {storageMode !== StorageMode.LOCAL_ONLY && (
            <ToggleRow
              icon="cloud-upload-outline"
              iconColor={palette.accentText}
              title="Auto Backup"
              subtitle="Automatically backup new entries"
              value={autoBackup}
              onValueChange={handleAutoBackupToggle}
            />
          )}
        </View>

        {/* Account */}
        {user && (
          <>
            <SectionHeader title="ACCOUNT" icon="person" />
            <View style={styles.section}>
              <SettingsRow
                icon="person-outline"
                iconColor={palette.textMuted}
                title={user.displayName || user.email}
                subtitle={user.email}
                showChevron={false}
              />
              <SettingsRow
                icon="key-outline"
                iconColor={palette.textMuted}
                title="Change password"
                onPress={() => navigation.navigate('ChangePassword')}
              />
              {/* 074 T056/T058: hidden entirely for an account with no password (hasPassword:
                  false) -- there is nothing left to protect with a second factor. */}
              {secondStepStatus?.hasPassword && (
                secondStepStatus.enabled ? (
                  <>
                    <SettingsRow
                      icon="shield-checkmark-outline"
                      iconColor={palette.textMuted}
                      title="Two-step sign-in"
                      subtitle={secondStepOnSubtitle(secondStepStatus.sparesLeft)}
                      showChevron={false}
                    />
                    <SettingsRow
                      icon="refresh-outline"
                      iconColor={palette.textMuted}
                      title="Make new spare codes"
                      onPress={() => navigation.navigate('SecondStepManage', { action: 'newSpareCodes' })}
                    />
                    <SettingsRow
                      icon="shield-outline"
                      iconColor={palette.textMuted}
                      title="Turn off"
                      onPress={() => navigation.navigate('SecondStepManage', { action: 'turnOff' })}
                    />
                  </>
                ) : (
                  <SettingsRow
                    icon="shield-outline"
                    iconColor={palette.textMuted}
                    title="Two-step sign-in"
                    subtitle="Off"
                    showChevron={false}
                    rightComponent={(
                      <TouchableOpacity onPress={() => navigation.navigate('SecondStepSetup')}>
                        <Text style={styles.settingsValue}>Turn on</Text>
                      </TouchableOpacity>
                    )}
                  />
                )
              )}
              {/* 074 T059/T060: Settings, Account group, "Download my memories" (US3,
                  a-p-dl-row) -- a static row, never reading anything itself; only pressing it
                  opens the registered DownloadMemories screen, which does the reading. */}
              <SettingsRow
                icon="download-outline"
                iconColor={palette.textMuted}
                title="Download my memories"
                subtitle="Get a copy of everything you saved"
                onPress={() => navigation.navigate('DownloadMemories')}
              />
              <SettingsRow
                icon="log-out-outline"
                iconColor={palette.danger}
                title="Log Out"
                onPress={handleLogout}
                danger
              />
              <SettingsRow
                icon="trash-outline"
                iconColor={palette.danger}
                title="Delete my account"
                subtitle="Sign out and erase your account"
                onPress={() => navigation.navigate('DeleteAccount')}
                danger
              />
            </View>
          </>
        )}

        {/* About */}
        <SectionHeader title="ABOUT" icon="information-circle" />
        <View style={styles.section}>
          <SettingsRow
            icon="document-text-outline"
            iconColor={palette.textMuted}
            title="Privacy Policy"
            onPress={handlePrivacyPolicy}
          />
          <SettingsRow
            icon="reader-outline"
            iconColor={palette.textMuted}
            title="Terms of Service"
            onPress={handleTermsOfService}
          />
          {/* 055 (T011, FR-009): same seven questions and answers as the web Help page. */}
          <SettingsRow
            icon="help-circle-outline"
            iconColor={palette.textMuted}
            title="Help"
            onPress={() => navigation.navigate('Help')}
          />
          <SettingsRow
            icon="information-circle-outline"
            iconColor={palette.textMuted}
            title="Version"
            value="1.0.0"
            showChevron={false}
          />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>FootPrint Journal</Text>
          <Text style={styles.footerSubtext}>Made with ❤️ for families</Text>
          {/* FR-025: the GeoNames town list is CC BY 4.0, and its licence asks for this credit. */}
          <Text style={styles.footerSubtext}>Place names: GeoNames (geonames.org), CC BY 4.0</Text>
        </View>
      </ScrollView>

      {/* Storage Mode Modal */}
      {showStorageModal && (
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setShowStorageModal(false)}
          />
          <StorageModeSelector
            currentMode={storageMode}
            onSelect={handleStorageModeChange}
            onClose={() => setShowStorageModal(false)}
          />
        </View>
      )}

      {/* Location Precision Modal */}
      {precisionAudience && (
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setPrecisionAudience(null)}
          />
          <PrecisionSelector
            title={precisionAudience === 'family' ? 'Family sees' : 'Friends see'}
            currentMeters={precisionAudience === 'family' ? familyMeters : friendsMeters}
            onSelect={(meters) => handlePrecisionChange(precisionAudience, meters)}
            onClose={() => setPrecisionAudience(null)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },

  // Content
  content: {
    flex: 1,
  },

  // Sync status card
  syncStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    margin: 16,
    padding: 16,
    backgroundColor: p.surface,
    borderRadius: 12,
  },
  syncStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncText: {
    fontSize: 15,
    fontWeight: '500',
  },
  syncButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: p.primary + '15',
    borderRadius: 8,
  },
  syncButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: p.primaryText,
  },

  // Section
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 8,
  },
  sectionIcon: {
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textMuted,
    letterSpacing: 0.5,
  },
  section: {
    backgroundColor: p.surface,
    marginHorizontal: 16,
    borderRadius: 12,
    overflow: 'hidden',
  },

  // Settings row
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.line,
  },
  settingsIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  settingsContent: {
    flex: 1,
  },
  settingsTitle: {
    fontSize: 16,
    color: p.textStrong,
  },
  settingsSubtitle: {
    fontSize: 13,
    color: p.textMuted,
    marginTop: 2,
  },
  settingsValue: {
    fontSize: 16,
    color: p.textMuted,
    marginRight: 8,
  },
  dangerText: {
    color: p.danger,
  },

  // Modal
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: p.overlayLight,
  },
  modalContent: {
    backgroundColor: p.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: p.textStrong,
  },
  modalSubtitle: {
    fontSize: 15,
    color: p.textMuted,
    marginBottom: 20,
  },

  // Mode option
  modeOption: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    backgroundColor: p.background,
  },
  modeOptionSelected: {
    backgroundColor: p.primary + '10',
    borderWidth: 1,
    borderColor: p.primary,
  },
  modeIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  modeContent: {
    flex: 1,
  },
  modeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  modeSubtitle: {
    fontSize: 13,
    color: p.textMuted,
    marginTop: 2,
  },
  modeDescription: {
    fontSize: 13,
    color: p.textSecondary,
    marginTop: 8,
    lineHeight: 18,
  },
  modeWarning: {
    fontSize: 12,
    color: p.warning,
    marginTop: 6,
    fontWeight: '500',
  },

  // Footer
  footer: {
    alignItems: 'center',
    padding: 32,
    paddingBottom: 48,
  },
  footerText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.textMuted,
  },
  footerSubtext: {
    fontSize: 13,
    color: p.iconMuted,
    marginTop: 4,
  },
}));
