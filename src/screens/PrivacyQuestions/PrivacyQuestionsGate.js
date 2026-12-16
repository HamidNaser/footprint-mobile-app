/**
 * The first-open questions, full screen over the app while `due` is not empty (054 T019,
 * contracts/screens.md). Shows `due[0]`; each save returns the new status, so the next screen
 * follows the returned `due`. No close and no back: Android's back button is swallowed.
 *
 * While a question shows, the busy registry is held (049 FR-007): answering is writing, so the
 * stale-link remount (`useStaleLinkRefresh`) waits until the last answer is saved.
 */
import React, { useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { makeStyles } from '../../theme/makeStyles';
import { usePrivacyStatus } from '../../context/PrivacyStatusContext';
import { useBusyWhile } from '../../services/busyRegistry';
import { setFindability, setLivesIn, setHiddenDetails } from '../../services/PrivacyChoicesService';
import { FINDABILITY, HIDDEN_DETAILS } from './wording';
import ChoiceQuestionScreen from './ChoiceQuestionScreen';
import LivesInScreen from './LivesInScreen';

export default function PrivacyQuestionsGate() {
  const styles = useStyles();
  const { accessToken, logout } = useAuth();
  const { due, apply } = usePrivacyStatus();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const current = due[0];
  useBusyWhile(Boolean(current), 'privacy-questions');

  useEffect(() => {
    if (!current) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [current]);

  if (!current) return null;

  const save = async (write, value) => {
    setSaving(true);
    setError(false);
    try {
      const body = await write(value, accessToken);
      apply(body);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  const common = { saving, error, onSignOut: () => logout() };
  let screen = null;
  if (current === 'findability') {
    screen = <ChoiceQuestionScreen key={current} copy={FINDABILITY} onChoose={(v) => save(setFindability, v)} {...common} />;
  } else if (current === 'livesIn') {
    screen = <LivesInScreen key={current} accessToken={accessToken} onSave={(c) => save(setLivesIn, c)} {...common} />;
  } else if (current === 'hiddenDetails') {
    screen = <ChoiceQuestionScreen key={current} copy={HIDDEN_DETAILS} onChoose={(v) => save(setHiddenDetails, v)} {...common} />;
  }
  if (!screen) return null;
  return <View style={styles.overlay}>{screen}</View>;
}

const useStyles = makeStyles((p) => ({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: p.surface, zIndex: 1000, elevation: 1000 },
}));
