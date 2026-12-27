/**
 * EventFormScreen — create or edit an event (full-screen modal).
 *
 * Create: pick a template from the horizontal carousel, then fill in the form.
 * Edit: same screen pre-populated from the passed event.
 * Saves via EventsApi when authenticated; in demo mode it explains that sign-in
 * is required and returns.
 */

import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { LocationPicker } from '../components/map';
import { TemplateCard, DateTimeField } from '../components/events';
import { EventsApi } from '../api';
import { EVENT_TEMPLATES, getTemplate, templateColours } from '../data/eventsData';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';
import { toDateKey, parseDateKey } from '../utils/journalDate';

export const buildInitialForm = (event) => {
  if (event) {
    return {
      templateId: event.templateId || 'party',
      title: event.title || '',
      subtitle: event.subtitle || '',
      date: event.date ? parseDateKey(toDateKey(event.date)) : new Date(),
      location: {
        name: event.location?.name || '',
        address: event.location?.address || '',
        lat: event.location?.lat ?? null,
        lng: event.location?.lng ?? null,
      },
      description: event.description || '',
      // A cancelled event is never sent as published again; the Hub refuses edits to it.
      publish: event.status === 'published',
    };
  }
  const soon = new Date();
  soon.setDate(soon.getDate() + 7);
  soon.setHours(18, 0, 0, 0);
  return {
    templateId: 'party',
    title: '',
    subtitle: '',
    date: soon,
    location: { name: '', address: '', lat: null, lng: null },
    description: '',
    publish: true,
  };
};

/** The Hub refuses making a published event a draft again, so the switch is only for the rest. */
export const canChoosePublish = (isEdit, event) => !(isEdit && event?.status === 'published');

const Field = ({ label, children }) => {
  const styles = useStyles();
  return (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {children}
  </View>
  );
};

export default function EventFormScreen() {
  const styles = useStyles();
  const { palette } = useLook();
  const navigation = useNavigation();
  const route = useRoute();
  const { mode = 'create', event } = route.params || {};
  const isEdit = mode === 'edit';

  const [form, setForm] = useState(() => buildInitialForm(isEdit ? event : null));
  const [saving, setSaving] = useState(false);
  const [showLocation, setShowLocation] = useState(false);

  const template = useMemo(() => getTemplate(form.templateId), [form.templateId]);
  const accent = templateColours(template, palette).accent;

  const update = useCallback((patch) => setForm((f) => ({ ...f, ...patch })), []);

  const handleSelectTemplate = useCallback(
    (t) => update({ templateId: t.id }),
    [update]
  );

  const handleLocationSelected = useCallback(
    (loc) => {
      update({
        location: {
          name: loc.name || '',
          address: loc.name || '',
          lat: loc.lat,
          lng: loc.lng,
        },
      });
      setShowLocation(false);
    },
    [update]
  );

  const handleSave = useCallback(async () => {
    if (!form.title.trim()) {
      Alert.alert('Title required', 'Please give your event a title.');
      return;
    }

    if (!EventsApi.isAuthenticated()) {
      Alert.alert(
        'Sign in to save',
        'Creating events requires an account. This is a demo preview — sign in to publish real invitations.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
      return;
    }

    setSaving(true);
    try {
      const payload = { ...form, coverImage: event?.coverImage || template.cover };
      if (isEdit) {
        await EventsApi.updateEvent(event.id, payload);
      } else {
        await EventsApi.createEvent(payload);
      }
      navigation.goBack();
    } catch (err) {
      // Report what actually went wrong. This used to blame the connection
      // unconditionally, so a 400 from a rejected field and a 401 from an
      // expired session looked identical -- and neither was the connection.
      console.warn('[EventForm] save failed:', err?.status, err?.code, err?.message);
      const detail = [err?.status, err?.code].filter(Boolean).join(' · ');
      Alert.alert(
        'Could not save',
        [err?.message || 'The event could not be saved.', detail && `(${detail})`]
          .filter(Boolean)
          .join('\n'),
      );
    } finally {
      setSaving(false);
    }
  }, [form, isEdit, event, template, navigation]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEdit ? 'Edit event' : 'New event'}</Text>
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: accent }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={palette.onPrimary} />
          ) : (
            <Text style={styles.saveText}>{isEdit ? 'Save' : 'Create'}</Text>
          )}
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Template carousel */}
          <Text style={styles.sectionLabel}>Choose a style</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.carousel}
            contentContainerStyle={styles.carouselContent}
          >
            {EVENT_TEMPLATES.map((t) => (
              <TemplateCard
                key={t.id}
                template={t}
                selected={form.templateId === t.id}
                onPress={handleSelectTemplate}
              />
            ))}
          </ScrollView>

          {/* Fields */}
          <Field label="Title">
            <TextInput
              style={styles.input}
              placeholder="e.g. Ava's Birthday"
              placeholderTextColor={palette.placeholderEvent}
              value={form.title}
              onChangeText={(title) => update({ title })}
            />
          </Field>

          <Field label="Subtitle">
            <TextInput
              style={styles.input}
              placeholder="e.g. Backyard party"
              placeholderTextColor={palette.placeholderEvent}
              value={form.subtitle}
              onChangeText={(subtitle) => update({ subtitle })}
            />
          </Field>

          <Field label="Date & time">
            <DateTimeField
              value={form.date}
              onChange={(date) => update({ date })}
              accent={accent}
            />
          </Field>

          <Field label="Location">
            <TouchableOpacity style={styles.locationBtn} onPress={() => setShowLocation(true)}>
              <Ionicons
                name={form.location.lat != null ? 'location' : 'location-outline'}
                size={18}
                color={accent}
              />
              <Text style={[styles.locationText, !form.location.name && styles.locationPlaceholder]}>
                {form.location.name || 'Pick a location'}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={palette.iconSlateFaint} />
            </TouchableOpacity>
          </Field>

          <Field label="Description">
            <TextInput
              style={[styles.input, styles.textarea]}
              placeholder="Add details for your guests…"
              placeholderTextColor={palette.placeholderEvent}
              value={form.description}
              onChangeText={(description) => update({ description })}
              multiline
              textAlignVertical="top"
            />
          </Field>

          {canChoosePublish(isEdit, event) && (
          <View style={styles.publishRow}>
            <View style={styles.flex}>
              <Text style={styles.publishTitle}>Publish now</Text>
              <Text style={styles.publishHint}>
                {form.publish ? 'Guests can see and RSVP.' : 'Saved as a private draft.'}
              </Text>
            </View>
            <Switch
              value={form.publish}
              onValueChange={(publish) => update({ publish })}
              trackColor={{ true: accent }}
            />
          </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <LocationPicker
        visible={showLocation}
        onClose={() => setShowLocation(false)}
        onSelect={handleLocationSelected}
        initialLocation={
          form.location.lat != null
            ? { lat: form.location.lat, lng: form.location.lng, name: form.location.name }
            : undefined
        }
        title="Event location"
        primaryColor={accent}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: { flex: 1, backgroundColor: p.backgroundBlue },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: p.lineSlate,
    backgroundColor: p.surface,
  },
  headerBtn: { minWidth: 60 },
  cancelText: { fontSize: 15, color: p.textSlateMuted },
  headerTitle: { fontSize: 17, fontWeight: '700', color: p.textSlate },
  saveBtn: {
    minWidth: 60,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveText: { color: p.onPrimary, fontSize: 14, fontWeight: '700' },
  content: { padding: 16, paddingBottom: 48 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: p.textSlateSecondary, marginBottom: 10 },
  carousel: { marginBottom: 20, marginHorizontal: -16 },
  carouselContent: { paddingHorizontal: 16 },
  field: { marginBottom: 16 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: p.textSlateStrong, marginBottom: 6 },
  input: {
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.lineSlate,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: p.textSlate,
  },
  textarea: { height: 100 },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: p.surface,
    borderWidth: 1,
    borderColor: p.lineSlate,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  locationText: { flex: 1, fontSize: 15, color: p.textSlate },
  locationPlaceholder: { color: p.placeholderEvent },
  publishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.surface,
    borderRadius: 12,
    padding: 16,
    marginTop: 4,
  },
  publishTitle: { fontSize: 15, fontWeight: '600', color: p.textSlate },
  publishHint: { fontSize: 12, color: p.textSlateMuted, marginTop: 2 },
}));
