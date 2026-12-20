/**
 * JournalLookScreen -- feature 073-journal-looks (specs/073-journal-looks), T013.
 *
 * Settings -> "Journal look" (FR-009): one full screen, never a popup, with a live preview,
 * Journal type, Background, Font, Text size and Text colour, and Cancel and Save at the bottom.
 * T012 registered the route ('JournalLook', in `AppNavigator.js`) and left a placeholder body;
 * this is the screen. The route name, its registration and the Settings row are unchanged.
 *
 * **Nothing here is saved until Save (FR-010).** Every pick writes to this component's own
 * `choices` state and nothing else: no service, no cache, no request. The preview is drawn from
 * that same state, which is why it changes the moment a pick is made (US3 scenario 3). Cancel,
 * the back arrow and a gesture/hardware back all simply leave -- the state goes with the
 * component and nothing was ever written, so there is nothing to undo. That is FR-010's plain
 * wording taken plainly: no "discard your changes?" prompt, because this app has no such pattern
 * anywhere else and inventing one here would make a cancelled screen harder to leave than a
 * saved one.
 *
 * **The preview is the real thing, not an impression of it.** It draws its text through
 * `getJournalTextStyle` (T008) with `isFontAvailable` (T011) -- the exact call
 * `JournalEntryCard` makes for a real entry, with the same defaults -- and resolves its picture
 * through `useResolvedBackground` (the catalogue and lookup T010 built, lifted into
 * `components/journal/journalBackgrounds.js` so both read one copy). So a font that has not
 * finished loading shows as Default here *and* on the Journal, rather than the preview
 * promising something the Journal will not draw.
 *
 * **Colour.** The phone offers six swatches (`TEXT_COLOUR_SWATCHES`), the same six and the same
 * values as the web's own `colorPresets`. Black is "automatic" and is stored as `null`, exactly
 * as the web stores it. A colour chosen on the web that is none of the six is kept in `choices`
 * exactly as it came, shown in the preview, drawn with **none** of the six ticked, and sent back
 * unchanged by a Save that only changed something else (FR-014) -- the route replaces all five
 * fields, so "leave the colour alone" means re-sending it, and a swatch default put there
 * instead would silently destroy it.
 *
 * **Save needs a connection (FR-013).** `NetworkMonitor.isOffline()` is checked before anything
 * is sent, so with no connection there is no request at all -- not a request that fails. A
 * connection that drops between that check and the write lands as an offline error from
 * `ApiClient` and says the same thing. Either way nothing is written anywhere (`LookService
 * .saveLook` caches only what the server accepted) and the choices stay on screen to try again.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useLook } from '../theme/LookProvider';
import { makeStyles } from '../theme/makeStyles';
import { fontFamilyFor, isFontAvailable } from '../theme/fonts';
import {
  DEFAULT_FONT,
  DEFAULT_TEXT_SIZE,
  FONT_SCALE,
  TEXT_COLOUR_SWATCHES,
  TEXT_SIZE_SCALE,
  getJournalTextStyle,
  isAutomaticTextColour,
  sameColour,
  textColourForAccount,
} from '../theme/journalLook';
import {
  JOURNAL_TYPES,
  builtInBackgroundsFor,
  builtInIdForType,
  listCustomBackgrounds,
  useResolvedBackground,
} from '../components/journal/journalBackgrounds';
import { LookService } from '../services/LookService';
import { NetworkMonitor } from '../sync/NetworkMonitor';
import { isOffline } from '../utils/isOffline';

/** Draft wording; US3 scenario 2 settles what the sections are, not what they are called. */
const FONT_OPTIONS = [
  { id: 'default', name: 'Default' },
  { id: 'serif', name: 'Serif' },
  { id: 'monospace', name: 'Monospace' },
  { id: 'handwriting', name: 'Handwriting' },
  { id: 'elegant', name: 'Elegant' },
];

const TEXT_SIZE_OPTIONS = [
  { id: 'small', name: 'Small' },
  { id: 'medium', name: 'Medium' },
  { id: 'large', name: 'Large' },
];

/**
 * A sentence to show the look on, in the preview. Deliberately fixed rather than a real entry:
 * the first entry in somebody's journal is private writing, and putting it under a row of
 * pickers in Settings shows it to whoever is looking over their shoulder for no gain.
 */
const PREVIEW_SENTENCE = 'Picnic at the lake. Yusuf brought the good bread.';

const NEEDS_CONNECTION = 'Saving your journal look needs a connection. Nothing was changed.';
const COULD_NOT_SAVE = 'Your journal look could not be saved. Nothing was changed.';

/**
 * The look as this screen has to show it: every picker needs exactly one thing ticked, and the
 * save route refuses a missing field, so a never-chosen (`null`) or unrecognised value reads as
 * the same default the web starts from -- Events, its first background, Default, Medium, and
 * Black, which is automatic.
 *
 * `textColour` is the one field passed through untouched, including a colour none of the six
 * swatches offers: that is the value FR-014 is about keeping.
 *
 * A built-in background is read under the type actually shown, so a pair that does not match --
 * an `events` journal holding `classic-2`, or a `modern` journal from before that layout was
 * dropped -- is repaired to the same picture under the type shown rather than left as a pair
 * neither client can resolve. Position names the picture under either prefix, so this changes
 * which picture is drawn by nothing. An upload, a made journal and a retired or unknown
 * position belong to no type and are left exactly as they are.
 */
function asChoices(look) {
  const journalType = JOURNAL_TYPES.some((t) => t.id === look?.journalType)
    ? look.journalType
    : JOURNAL_TYPES[0].id;
  return {
    journalType,
    backgroundId: look?.backgroundId
      ? (builtInIdForType(look.backgroundId, journalType) ?? look.backgroundId)
      : `${journalType}-1`,
    font: Object.prototype.hasOwnProperty.call(FONT_SCALE, look?.font) ? look.font : DEFAULT_FONT,
    textSize: Object.prototype.hasOwnProperty.call(TEXT_SIZE_SCALE, look?.textSize)
      ? look.textSize
      : DEFAULT_TEXT_SIZE,
    textColour: look?.textColour ?? null,
  };
}

export default function JournalLookScreen({ navigation }) {
  const { look: theme, palette } = useLook();
  const styles = useStyles();
  const { user } = useAuth();

  const [choices, setChoices] = useState(() => asChoices(LookService.getCachedLookSync()));
  const [ownBackgrounds, setOwnBackgrounds] = useState([]);
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  // Once a pick has been made, a fetch landing late must not overwrite it: the cached look this
  // screen opened on can be `DEFAULT_LOOK` (nothing has warmed it yet), so the fetch is worth
  // making -- but somebody who has already chosen a font would see it jump back.
  const chosen = useRef(false);

  useEffect(() => {
    let alive = true;
    LookService.getLook()
      .then((fetched) => {
        if (!alive || chosen.current) return;
        setChoices(asChoices(fetched));
      })
      // `getLook` does not reject (it falls back to the cache), but a screen must never be
      // brought down by one that somehow did -- the cached look it opened on still stands.
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    listCustomBackgrounds()
      .then((own) => { if (alive) setOwnBackgrounds(own); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const choose = useCallback((change) => {
    chosen.current = true;
    // A pick is never a save, so an old refusal must not be left sitting under the buttons as
    // though it described the choices now on screen.
    setMessage(null);
    setChoices((previous) => ({ ...previous, ...change }));
  }, []);

  const chooseType = useCallback((journalType) => {
    chosen.current = true;
    setMessage(null);
    setChoices((previous) => ({
      ...previous,
      journalType,
      // Both types draw from one ordered catalogue, so position `n` is the same picture under
      // either prefix: switching type keeps the picture they chose rather than un-ticking the
      // whole row. An upload or a made journal belongs to no type and is left exactly as it is.
      backgroundId: builtInIdForType(previous.backgroundId, journalType) ?? previous.backgroundId,
    }));
  }, []);

  const backgrounds = useMemo(
    // Their own journals first, above FootPrint's own, as the web lists them (FR-017).
    () => [...ownBackgrounds, ...builtInBackgroundsFor(choices.journalType)],
    [ownBackgrounds, choices.journalType],
  );

  const preview = useResolvedBackground(choices.backgroundId);

  // Exactly the call `JournalEntryCard` makes, defaults and all, so the preview is what the
  // Journal will draw rather than a second opinion about it.
  const previewTextStyle = useMemo(
    () => getJournalTextStyle(choices, theme, palette, { fontAvailable: isFontAvailable }),
    [choices, theme, palette],
  );

  const authorName = user?.displayName || user?.name || user?.email || 'You';

  const onSave = useCallback(async () => {
    if (saving) return;
    setMessage(null);

    // FR-013: with no connection there is no request at all, so there is nothing that could
    // half-succeed. `ApiClient` would refuse it too, but only after the screen had said it was
    // saving.
    if (NetworkMonitor.isOffline()) {
      setMessage(NEEDS_CONNECTION);
      return;
    }

    setSaving(true);
    try {
      await LookService.saveLook({
        journalType: choices.journalType,
        backgroundId: choices.backgroundId,
        font: choices.font,
        textSize: choices.textSize,
        // Automatic/Black goes as `null`, the way the web stores it; any other colour goes
        // exactly as it stands, including a custom one this screen never offered (FR-014).
        textColour: textColourForAccount(choices.textColour),
      });
      navigation.goBack();
    } catch (error) {
      setMessage(isOffline(error) ? NEEDS_CONNECTION : (error?.message || COULD_NOT_SAVE));
    } finally {
      setSaving(false);
    }
  }, [saving, choices, navigation]);

  const onCancel = useCallback(() => navigation.goBack(), [navigation]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity testID="journal-look-back" onPress={onCancel} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={palette.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Journal look</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.sectionTitle}>PREVIEW</Text>
        <View style={styles.previewFrame} testID="journal-look-preview">
          {!!preview.uri && (
            <Image
              testID="journal-look-preview-image"
              source={{ uri: preview.uri }}
              style={[StyleSheet.absoluteFill, styles.previewImage]}
              resizeMode="cover"
            />
          )}
          <View style={styles.previewCard}>
            <Text style={styles.previewAuthor}>{authorName}</Text>
            <Text testID="journal-look-preview-text" style={[styles.previewText, previewTextStyle]}>
              {PREVIEW_SENTENCE}
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>JOURNAL TYPE</Text>
        <View style={styles.chipRow}>
          {JOURNAL_TYPES.map((type) => {
            const isSelected = choices.journalType === type.id;
            return (
              <TouchableOpacity
                key={type.id}
                testID={`journal-look-type-${type.id}`}
                style={[styles.chip, isSelected && styles.chipSelected]}
                onPress={() => chooseType(type.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipLabel, isSelected && styles.chipLabelSelected]}>{type.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>BACKGROUND</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
          {backgrounds.map((background) => {
            const isSelected = choices.backgroundId === background.id;
            return (
              <TouchableOpacity
                key={background.id}
                testID={`journal-look-background-${background.id}`}
                style={styles.thumb}
                onPress={() => choose({ backgroundId: background.id })}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={background.name}
                activeOpacity={0.7}
              >
                <View style={[styles.thumbFrame, isSelected && styles.thumbFrameSelected]}>
                  {!!background.uri && (
                    <Image source={{ uri: background.uri }} style={styles.thumbImage} resizeMode="cover" />
                  )}
                </View>
                <Text style={styles.thumbLabel} numberOfLines={1}>{background.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.sectionTitle}>FONT</Text>
        <View style={styles.chipRow}>
          {FONT_OPTIONS.map((font) => {
            const isSelected = choices.font === font.id;
            return (
              <TouchableOpacity
                key={font.id}
                testID={`journal-look-font-${font.id}`}
                style={[styles.chip, isSelected && styles.chipSelected]}
                onPress={() => choose({ font: font.id })}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.7}
              >
                {/* Each option is written in its own typeface -- through `fontFamilyFor`, so one
                    that has not finished loading reads in the Default family here too rather
                    than claiming a face the platform cannot draw (FR-011). */}
                <Text
                  style={[
                    styles.chipLabel,
                    isSelected && styles.chipLabelSelected,
                    { fontFamily: fontFamilyFor(font.id) },
                  ]}
                >
                  {font.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>TEXT SIZE</Text>
        <View style={styles.chipRow}>
          {TEXT_SIZE_OPTIONS.map((size) => {
            const isSelected = choices.textSize === size.id;
            return (
              <TouchableOpacity
                key={size.id}
                testID={`journal-look-size-${size.id}`}
                style={[styles.chip, isSelected && styles.chipSelected]}
                onPress={() => choose({ textSize: size.id })}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.chipLabel,
                    isSelected && styles.chipLabelSelected,
                    { fontSize: 15 * TEXT_SIZE_SCALE[size.id] },
                  ]}
                >
                  {size.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>TEXT COLOUR</Text>
        <View style={styles.swatchRow}>
          {TEXT_COLOUR_SWATCHES.map((swatch) => {
            // The Black swatch is the automatic one, and automatic is stored as `null` -- so it
            // is ticked for `null` as well as for `#333333`. Any colour the account holds that
            // is none of the six ticks nothing at all (FR-014).
            const isSelected = isAutomaticTextColour(swatch.colour)
              ? isAutomaticTextColour(choices.textColour)
              : sameColour(choices.textColour, swatch.colour);
            return (
              <TouchableOpacity
                key={swatch.id}
                testID={`journal-look-colour-${swatch.id}`}
                style={[
                  styles.swatch,
                  { backgroundColor: swatch.colour },
                  isSelected && styles.swatchSelected,
                ]}
                onPress={() => choose({ textColour: textColourForAccount(swatch.colour) })}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={swatch.name}
                activeOpacity={0.7}
              >
                {isSelected && <Ionicons name="checkmark" size={18} color={palette.onPrimary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {theme === 'dark' && (
          <View testID="journal-look-dark-note" style={styles.note}>
            <Text style={styles.noteText}>
              On the Dark look your colour is lightened so the text stays easy to read.
            </Text>
            <Text style={styles.noteText}>Black means &quot;automatic&quot;.</Text>
          </View>
        )}

        <View style={styles.note}>
          <Text style={styles.noteText}>Saved to your account. The website shows the same.</Text>
        </View>
      </ScrollView>

      {!!message && (
        <View testID="journal-look-message" style={styles.message}>
          <Ionicons name="alert-circle-outline" size={18} color={palette.danger} />
          <Text style={styles.messageText}>{message}</Text>
        </View>
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          testID="journal-look-cancel"
          style={[styles.button, styles.cancelButton]}
          onPress={onCancel}
          accessibilityRole="button"
          activeOpacity={0.7}
        >
          <Text style={styles.cancelLabel}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="journal-look-save"
          style={[styles.button, styles.saveButton, saving && styles.saveButtonBusy]}
          onPress={onSave}
          disabled={saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          activeOpacity={0.7}
        >
          <Text style={styles.saveLabel}>{saving ? 'Saving…' : 'Save'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.surface,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: p.textStrong,
  },
  headerSpacer: {
    width: 24,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: p.textMuted,
    marginTop: 20,
    marginBottom: 8,
  },
  previewFrame: {
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'center',
    paddingHorizontal: 12,
    backgroundColor: p.fillSubtle,
  },
  previewImage: {
    borderRadius: 12,
  },
  previewCard: {
    borderRadius: 10,
    padding: 12,
    backgroundColor: p.surface,
  },
  previewAuthor: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textStrong,
    marginBottom: 4,
  },
  previewText: {
    color: p.textLabel,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chip: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.surface,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 10,
    marginBottom: 10,
  },
  chipSelected: {
    borderColor: p.primary,
    borderWidth: 2,
  },
  chipLabel: {
    fontSize: 15,
    color: p.textLabel,
  },
  chipLabelSelected: {
    color: p.primaryText,
  },
  thumbRow: {
    paddingRight: 8,
  },
  thumb: {
    width: 84,
    marginRight: 10,
  },
  thumbFrame: {
    height: 62,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: p.line,
    backgroundColor: p.fillSubtle,
    overflow: 'hidden',
  },
  thumbFrameSelected: {
    borderColor: p.primary,
    borderWidth: 2,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbLabel: {
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    color: p.textSecondary,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 12,
    marginBottom: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: p.line,
  },
  swatchSelected: {
    borderColor: p.primary,
    borderWidth: 3,
  },
  note: {
    marginTop: 8,
  },
  noteText: {
    fontSize: 13,
    lineHeight: 18,
    color: p.textMuted,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: p.dangerTint,
  },
  messageText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: p.danger,
  },
  footer: {
    flexDirection: 'row',
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: p.line,
    backgroundColor: p.surface,
  },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: p.line,
    marginRight: 12,
    backgroundColor: p.surface,
  },
  cancelLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.textLabel,
  },
  saveButton: {
    backgroundColor: p.primary,
  },
  saveButtonBusy: {
    opacity: 0.6,
  },
  saveLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));
