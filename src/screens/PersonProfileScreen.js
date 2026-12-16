/**
 * PersonProfileScreen -- somebody else's read-only Profile screen (038 T020, FR-016, FR-017,
 * FR-018, FR-025, SC-006).
 *
 * Reached from Family's or Friends' "View profile" (the route named `PersonProfile`, registered
 * on the **root** stack above the tabs by T008 with a "Coming soon" placeholder -- this file
 * replaces that placeholder's body outright; T008 only ever registered the route name, nothing
 * else needs to change to pick this up). Laid out like the viewer's own `ProfileScreen.js`: photo,
 * name, "Lives in" directly under the name, then General Information (Birth Date), Education and
 * Employment -- each shown only when `SocialService.getPersonProfile` (T004) actually returned it,
 * never as an empty heading (FR-018).
 *
 * **Why there is nothing to edit here, structurally and not just by omission.** This screen never
 * imports `ProfileService`, never renders a `TextInput`, a Settings button, a camera, a pencil or
 * an add (+) control, and never reads an `email`, `phone` or address field -- because
 * `getPersonProfile`'s adapted profile (`SocialService.adaptPersonProfile`) carries no such keys
 * at all. A field this screen does not destructure cannot leak onto it by accident.
 *
 * **`route.params`**: `{ userId, name, from: 'Family' | 'Friends' }` (contracts/phone-screens.md).
 * `from` only ever chooses the back pill's words -- "← Back to Family" / "← Back to Friends" --
 * and both it and the phone's own Back are a plain `navigation.goBack()`. This is a root-stack
 * screen pushed on top of whichever tab the viewer was on, so the default pop already returns them
 * there as they left it (FR-017); nothing here re-implements that.
 *
 * **Anything but `ok`.** `notFound` and `cannotCheck` show the generic "Can't show Name's profile
 * right now", and nothing else but ← Back; `notAllowed` says the real reason instead --
 * "You're not connected to Name", the same words `menuFor`'s advisory check already shows
 * elsewhere, reused rather than invented (038-Q2/038-Q3) -- so a settled "not allowed" fact is
 * never mistaken for a technical one. Only `cannotCheck` also offers Try again: it is the one
 * outcome that might answer differently on a second ask (a flaky request, briefly offline);
 * `notAllowed` and `notFound` are settled facts a retry cannot change ("Sharing fails closed",
 * `CLAUDE.md`).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import Avatar from '../components/Avatar';
import { getPersonProfile, formatBirthday, locationText } from '../services/SocialService';
import { notConnectedReason } from './personMenuRules';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

/** "← Back to Family" / "← Back to Friends" -- or plain "← Back" for anything else. */
function backWordsFor(from) {
  if (from === 'Family' || from === 'Friends') return `← Back to ${from}`;
  return '← Back';
}

/** The one way out of this screen, worded by where the viewer came from (FR-017). */
const BackPill = ({ from, onPress }) => {
  const styles = useStyles();
  return (
  <TouchableOpacity
    style={styles.backPill}
    onPress={onPress}
    accessibilityRole="button"
    testID="person-profile-back"
  >
    <Text style={styles.backPillText}>{backWordsFor(from)}</Text>
  </TouchableOpacity>
);
};

/** A read-only section: absent entirely, heading included, when `visible` is false (FR-018). */
const Section = ({ title, visible, children }) => {
  const styles = useStyles();
  if (!visible) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionContent}>{children}</View>
    </View>
  );
};

const EducationRow = ({ education }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.card}>
    <View style={styles.cardIconContainer}>
      <Ionicons name="school" size={20} color={palette.accentText} />
    </View>
    <Text style={styles.cardTitle}>{education.institution}</Text>
    {education.degree ? (
      <Text style={styles.cardSubtitle}>
        {education.degree}{education.field ? ` in ${education.field}` : ''}
      </Text>
    ) : null}
    {education.startYear ? (
      <Text style={styles.cardMeta}>
        {education.startYear}{education.endYear ? ` - ${education.endYear}` : ' - Present'}
      </Text>
    ) : null}
  </View>
);
};

const EmploymentRow = ({ employment }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
  <View style={styles.card}>
    <View style={styles.cardIconContainer}>
      <Ionicons name="briefcase" size={20} color={palette.success} />
    </View>
    <Text style={styles.cardTitle}>{employment.title || 'Position'}</Text>
    {employment.company ? <Text style={styles.cardSubtitle}>{employment.company}</Text> : null}
    {employment.isCurrent ? <Text style={styles.cardMeta}>Present</Text> : null}
  </View>
);
};

/** Only ← Back and the message (FR-025); Try again for `cannotCheck` alone. */
const Notice = ({ from, name, status, onBack, onRetry }) => {
  const styles = useStyles();
  return (
  <SafeAreaView style={styles.container}>
    <BackPill from={from} onPress={onBack} />
    <View style={styles.notice}>
      <Text style={styles.noticeText}>
        {status === 'notAllowed' ? notConnectedReason(name) : `Can't show ${name}'s profile right now`}
      </Text>
      {status === 'cannotCheck' ? (
        <TouchableOpacity
          style={styles.retryButton}
          onPress={onRetry}
          accessibilityRole="button"
          testID="person-profile-retry"
        >
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  </SafeAreaView>
);
};

export default function PersonProfileScreen({ route, navigation }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { accessToken } = useAuth();
  const params = route?.params || {};
  const { userId, name, from } = params;

  const [status, setStatus] = useState('loading');
  const [profile, setProfile] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    const result = await getPersonProfile(accessToken, userId);
    if (result.status === 'ok') {
      setProfile(result.profile);
      setStatus('ok');
    } else {
      setProfile(null);
      setStatus(result.status);
    }
  }, [accessToken, userId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBack = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.container}>
        <BackPill from={from} onPress={handleBack} />
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (status !== 'ok') {
    return <Notice from={from} name={name} status={status} onBack={handleBack} onRetry={load} />;
  }

  const locationLine = locationText(profile.location);
  const birthdayLine = formatBirthday(profile.birthDate);
  const hasEducation = Array.isArray(profile.education) && profile.education.length > 0;
  const hasEmployment = Array.isArray(profile.employment) && profile.employment.length > 0;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <BackPill from={from} onPress={handleBack} />
          <Avatar src={profile.avatarUrl} name={profile.name} size={100} style={styles.avatar} />
          <Text style={styles.userName}>{profile.name}</Text>
          {locationLine ? (
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={14} color={palette.textSecondary} />
              <Text style={styles.locationText}>{locationLine}</Text>
            </View>
          ) : null}
        </View>

        <Section title="General Information" visible={!!birthdayLine}>
          <View style={styles.fieldContainer}>
            <Text style={styles.fieldLabel}>Birth Date</Text>
            <Text style={styles.fieldValue}>{birthdayLine}</Text>
          </View>
        </Section>

        <Section title="Education" visible={hasEducation}>
          {hasEducation
            ? profile.education.map((edu) => (
              <EducationRow key={edu.id || edu.institution} education={edu} />
            ))
            : null}
        </Section>

        <Section title="Employment" visible={hasEmployment}>
          {hasEmployment
            ? profile.employment.map((emp) => (
              <EmploymentRow key={emp.id || emp.company} employment={emp} />
            ))
            : null}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },

  // Back pill
  backPill: {
    alignSelf: 'flex-start',
    backgroundColor: p.surface,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    margin: 16,
  },
  backPillText: {
    fontSize: 16,
    fontWeight: '600',
    color: p.accentText,
  },

  // Header
  header: {
    alignItems: 'center',
    paddingBottom: 24,
    backgroundColor: p.surface,
    marginBottom: 16,
  },
  avatar: {
    marginBottom: 12,
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: p.textStrong,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  locationText: {
    fontSize: 14,
    color: p.textSecondary,
    marginLeft: 4,
  },

  // Sections
  section: {
    backgroundColor: p.surface,
    marginBottom: 16,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: p.lineLight,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: p.textStrong,
  },
  sectionContent: {
    padding: 16,
  },

  // General Information's one field
  fieldContainer: {
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    color: p.textSecondary,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  fieldValue: {
    fontSize: 16,
    color: p.textStrong,
  },

  // Education / Employment cards
  card: {
    backgroundColor: p.backgroundProfile,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  cardIconContainer: {
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textStrong,
  },
  cardSubtitle: {
    fontSize: 14,
    color: p.textSecondary,
    marginTop: 2,
  },
  cardMeta: {
    fontSize: 13,
    color: p.textGrey,
    marginTop: 8,
  },

  // Notice (notAllowed / notFound / cannotCheck)
  notice: {
    backgroundColor: p.surface,
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 24,
    alignItems: 'center',
  },
  noticeText: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: p.accent,
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryText: {
    fontSize: 16,
    fontWeight: '600',
    color: p.accentText,
  },
}));
