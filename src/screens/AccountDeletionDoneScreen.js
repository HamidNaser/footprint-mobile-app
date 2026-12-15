/**
 * AccountDeletionDoneScreen (feature 042): the signed-out side's copy of the delete flow's last
 * step. AppNavigator shows it instead of Login while AuthContext holds a scheduled deletion, so
 * the erase date stays on screen even if the phone was signed out underneath the delete flow
 * (FR-010, US1-AS5). "Go to sign in" dismisses it, and Login takes its place.
 */

import React from 'react';
import { useAuth } from '../context/AuthContext';
import AccountDeletionDone from '../components/auth/AccountDeletionDone';

export default function AccountDeletionDoneScreen({ navigation }) {
  const { deletionScheduled, dismissDeletionScheduled } = useAuth();
  return (
    <AccountDeletionDone
      dueDate={deletionScheduled?.dueDateLocal || ''}
      wiped={!!deletionScheduled?.wiped}
      onFinish={dismissDeletionScheduled}
      navigation={navigation}
    />
  );
}
