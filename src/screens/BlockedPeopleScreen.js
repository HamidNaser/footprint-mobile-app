/**
 * BlockedPeopleScreen (039 T035, FR-024) -- Settings -> Privacy -> Blocked people.
 *
 * Lists `GET users/me/blocks` with Unblock on each row. Unblocking reconnects nothing: the two are
 * strangers again. Fails closed: a list that cannot be read says so, and is never shown as "nobody blocked".
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { getBlocks, unblock } from '../services/RequestsService';
import Avatar from '../components/Avatar';
import {
  BACK_LABEL,
  BLOCKED_INTRO,
  BLOCKED_LOAD_FAILED_TEXT,
  BLOCKED_NOBODY_TEXT,
  BLOCKED_PEOPLE_TITLE,
  RETRY_BUTTON,
  UNBLOCK_BUTTON,
  UNBLOCK_FAILED_TEXT,
  blockedLine,
} from '../components/requests/requestsWording';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';

export default function BlockedPeopleScreen({ navigation }) {
  const { palette } = useLook();
  const styles = useStyles();
  const { accessToken } = useAuth();
  const [people, setPeople] = useState(null); // null = loading or unreadable
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [failedId, setFailedId] = useState(null);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const load = useCallback(async () => {
    try {
      const list = await getBlocks(accessToken);
      if (mounted.current) { setPeople(list); setFailed(false); }
    } catch {
      if (mounted.current) { setPeople(null); setFailed(true); }
    }
  }, [accessToken]);

  useEffect(() => { load(); }, [load]);

  const doUnblock = useCallback(async (person) => {
    if (busyId) return;
    setBusyId(person.userId);
    setFailedId(null);
    try {
      await unblock(person.userId, accessToken);
      if (mounted.current) setPeople((prev) => (prev ? prev.filter((p) => p.userId !== person.userId) : prev));
    } catch {
      if (mounted.current) setFailedId(person.userId);
    } finally {
      if (mounted.current) setBusyId(null);
    }
  }, [accessToken, busyId]);

  const renderBody = () => {
    if (failed) {
      return (
        <View style={styles.center}>
          <Text style={styles.muted}>{BLOCKED_LOAD_FAILED_TEXT}</Text>
          <TouchableOpacity onPress={load} accessibilityRole="button" testID="blocked-retry">
            <Text style={styles.link}>{RETRY_BUTTON}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (people === null) return null;
    if (people.length === 0) return <Text style={styles.empty}>{BLOCKED_NOBODY_TEXT}</Text>;
    return people.map((person) => (
      <View key={person.userId} style={styles.row} testID={`blocked-row-${person.userId}`}>
        <Avatar src={person.avatarUrl} name={person.name} size={44} />
        <View style={styles.rowText}>
          <Text style={styles.name}>{person.name}</Text>
          <Text style={styles.line}>{blockedLine(person)}</Text>
          {failedId === person.userId && (
            <Text style={styles.failed} testID={`unblock-failed-${person.userId}`}>{UNBLOCK_FAILED_TEXT}</Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => doUnblock(person)}
          disabled={busyId === person.userId}
          accessibilityRole="button"
          testID={`unblock-${person.userId}`}
        >
          <Text style={[styles.link, busyId === person.userId && styles.disabled]}>{UNBLOCK_BUTTON}</Text>
        </TouchableOpacity>
      </View>
    ));
  };

  return (
    <SafeAreaView style={styles.container} testID="blocked-people-screen">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} accessibilityRole="button" accessibilityLabel={BACK_LABEL} testID="blocked-back">
          <Ionicons name="chevron-back" size={26} color={palette.primaryText} />
        </TouchableOpacity>
        <Text style={styles.title}>{BLOCKED_PEOPLE_TITLE}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.muted}>{BLOCKED_INTRO}</Text>
        {renderBody()}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.pageSoft },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  title: { fontSize: 26, fontWeight: '700', color: p.textInk, marginLeft: 4 },
  body: { padding: 16 },
  muted: { fontSize: 13, color: p.textSlateMuted, marginBottom: 12 },
  empty: { fontSize: 15, color: p.textSlateMuted, textAlign: 'center', marginVertical: 24 },
  center: { alignItems: 'center', marginVertical: 24 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, padding: 16, borderRadius: 16, backgroundColor: p.surface },
  rowText: { flex: 1, marginLeft: 12 },
  name: { fontSize: 16, fontWeight: '600', color: p.textInk },
  line: { fontSize: 14, color: p.textSlateMuted, marginTop: 2 },
  failed: { fontSize: 13, color: p.dangerStrong, marginTop: 4 },
  link: { fontSize: 15, fontWeight: '600', color: p.primaryText, paddingVertical: 8 },
  disabled: { opacity: 0.5 },
}));
