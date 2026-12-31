/**
 * InterviewModeScreen - Guided interview for capturing elder stories
 *
 * A special mode that guides users through asking family members
 * about their memories at specific places. Designed to be simple
 * and accessible for recording stories from older relatives.
 *
 * Features:
 * - Large, clear UI for accessibility
 * - Step-by-step guided questions
 * - Voice recording with waveform visualization
 * - Photo attachment option
 * - Progress saving
 * - Can pause and resume later
 *
 * 053 T016 (research R4): `AppNavigator` registers this screen as a component, but it used to
 * read `person`, `place`, `memory`, `onClose` as props it was never given -- every caller
 * (`PlacesScreen.js` -> `handleStartInterview`) navigates here with `{ person, place, memory }`
 * as route params instead. It now reads `route.params` and closes with `navigation.goBack()`,
 * the way every other screen on this stack does.
 */

import React, { useState, useRef, useEffect, useCallback, useMemo, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  Animated,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import {
  useAudioRecorder,
  createAudioPlayer,
  setAudioModeAsync,
  requestRecordingPermissionsAsync,
  RecordingPresets,
} from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import { photoAccess, uploadFailureMessage } from '../utils/photoAccess';
import MediaApi from '../api/MediaApi';
import { isEntryId } from '../api/PlacesApi';
import { webRecordingOptions, microphoneUnavailableMessage, microphoneDeniedMessage } from '../web/microphoneGate';
import { createInterviewSession } from '../utils/interviewSession';
import { INTERVIEW_QUESTIONS } from '../utils/interviewQuestions';
import { VisibilityOptions, VISIBILITY_CONFIG } from '../components/journal/JournalComposeModal';
import SaveAudienceSheet from '../components/capture/SaveAudienceSheet';
import { makeStyles } from '../theme/makeStyles';
import { useLook } from '../theme/LookProvider';

// Theme colors

/** contracts/screens.md, "Story finish"/"Story saved"/"Nothing recorded"/"Not saved" -- same
 * wording as web's InterviewView.jsx (053 T014). */
const WHO_ELSE_HEADING = 'Who else can see this?';
const CLOSE_FAMILY_KIND = 'immediate_family';
const lockedPersonNote = (name) => `${name} can always see it.`;
const savedToText = (placeName) => `Saved to ${placeName}.`;
const NOTHING_RECORDED_TEXT = 'Nothing was recorded, so nothing was saved.';
const NOT_SAVED_TEXT = 'Not saved. Your words are still here.';

const AUDIENCE_CHOICES = Object.values(VisibilityOptions);

/**
 * Progress bar component
 */
const ProgressBar = memo(({ current, total }) => {
  const styles = useStyles();
  const progress = (current / total) * 100;

  return (
    <View style={styles.progressContainer}>
      <View style={styles.progressBar}>
        <Animated.View
          style={[styles.progressFill, { width: `${progress}%` }]}
        />
      </View>
      <Text style={styles.progressText}>
        Question {current} of {total}
      </Text>
    </View>
  );
});

/**
 * Interviewee header
 */
const IntervieweeHeader = memo(({ person, place, onClose }) => {
    const styles = useStyles();
    const { palette } = useLook();
    return (
  <View style={styles.header}>
    <TouchableOpacity onPress={onClose} style={styles.closeButton} testID="interview-close">
      <Ionicons name="close" size={28} color={palette.text} />
    </TouchableOpacity>
    <View style={styles.headerCenter}>
      <Image source={{ uri: person?.avatar }} style={styles.headerAvatar} />
      <Text style={styles.headerTitle}>
        Interview with {person?.firstName || 'Family'}
      </Text>
      <Text style={styles.headerSubtitle}>
        About {place?.name || 'this place'}
      </Text>
    </View>
    <TouchableOpacity style={styles.helpButton}>
      <Ionicons name="help-circle-outline" size={28} color={palette.textSecondary} />
    </TouchableOpacity>
  </View>
);
  });

/**
 * Large question card
 */
const QuestionCard = memo(({ question, questionNumber }) => {
    const styles = useStyles();
    return (
  <View style={styles.questionCard}>
    <View style={styles.questionNumber}>
      <Text style={styles.questionNumberText}>{questionNumber}</Text>
    </View>
    <Text style={styles.questionText}>{question.text}</Text>
    {question.hint && (
      <Text style={styles.questionHint}>{question.hint}</Text>
    )}
  </View>
);
  });

/**
 * Recording interface (large button for accessibility)
 */
const RecordingInterface = memo(({
  isRecording,
  duration,
  onStartRecording,
  onStopRecording,
  onPlayback,
  hasRecording,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isRecording) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isRecording]);

  const formatDuration = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <View style={styles.recordingContainer}>
      {isRecording && (
        <View style={styles.recordingIndicator}>
          <View style={styles.recordingDot} />
          <Text style={styles.recordingTime}>{formatDuration(duration)}</Text>
        </View>
      )}

      <View style={styles.recordingControls}>
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <TouchableOpacity
            style={[
              styles.recordButton,
              isRecording && styles.recordButtonRecording,
            ]}
            onPress={isRecording ? onStopRecording : onStartRecording}
            testID="interview-record-button"
          >
            <Ionicons
              name={isRecording ? 'stop' : 'mic'}
              size={48}
              color={palette.onPrimary}
            />
          </TouchableOpacity>
        </Animated.View>

        <Text style={styles.recordingLabel}>
          {isRecording
            ? 'Tap to stop recording'
            : hasRecording
              ? 'Tap to re-record'
              : 'Tap to start recording'}
        </Text>
      </View>

      {hasRecording && !isRecording && (
        <TouchableOpacity style={styles.playbackButton} onPress={onPlayback}>
          <Ionicons name="play-circle" size={32} color={palette.primaryText} />
          <Text style={styles.playbackText}>Play Recording</Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

/**
 * Text answer interface
 */
const TextAnswerInterface = memo(({ value, onChange }) => {
    const styles = useStyles();
    const { palette } = useLook();
    return (
  <View style={styles.textAnswerContainer}>
    <TextInput
      style={styles.textAnswer}
      value={value}
      onChangeText={onChange}
      placeholder="Type the answer here..."
      placeholderTextColor={palette.textSecondary}
      multiline
      numberOfLines={4}
    />
  </View>
);
  });

/**
 * Photo attachment button
 */
const PhotoAttachment = memo(({ photos, onAddPhoto }) => {
    const styles = useStyles();
    const { palette } = useLook();
    return (
  <View style={styles.photoSection}>
    <Text style={styles.photoLabel}>Add photos (optional)</Text>
    <View style={styles.photoRow}>
      {photos.map((photo, idx) => (
        <View key={idx} style={styles.photoThumb}>
          <Image source={{ uri: photo }} style={styles.photoImage} />
        </View>
      ))}
      <TouchableOpacity style={styles.addPhotoButton} onPress={onAddPhoto}>
        <Ionicons name="camera" size={24} color={palette.primaryText} />
        <Text style={styles.addPhotoText}>Add</Text>
      </TouchableOpacity>
    </View>
  </View>
);
  });

/**
 * The finish step's own audience question (053 T016, same lines/behaviour as web's T014
 * `InterviewView.jsx`), for a new entry only -- skipped entirely when appending to the
 * recorder's own memory (`appendingOwnMemory`, computed by the caller), whose audience the
 * server leaves untouched and ignores this body for regardless (046, unchanged).
 *
 * Reuses `VisibilityOptions`/`VISIBILITY_CONFIG` for the four chips, and (071 T014) the 058
 * `SaveAudienceSheet` for a group or specific people. The locked person is the subject of the
 * interview (research R3: "the memory's owner, or with no memory a connected person recorded").
 * On the people path the sheet's `lockedIds` puts them inside the people list; on the word paths
 * the server adds them itself (only when connected). The note beside the picker is plain text.
 * On the people path they are shared with even if not a connection, by design (FR-016, R5).
 */
const AudienceStep = memo(({
  subjectName, visibility, namedKind, pickedPeopleIds, onVisibilityChange, onOpenSheet,
}) => {
  const styles = useStyles();
  const { palette } = useLook();
  const hasOtherChoice = pickedPeopleIds.length > 0 || namedKind !== null;
  const summary = pickedPeopleIds.length > 0
    ? `${pickedPeopleIds.length} ${pickedPeopleIds.length === 1 ? 'person' : 'people'} chosen`
    : (namedKind === CLOSE_FAMILY_KIND ? 'Close family' : null);

  return (
    <View style={styles.audienceSection}>
      <Text style={styles.audienceHeading}>{WHO_ELSE_HEADING}</Text>
      <Text style={styles.audienceLockedNote} testID="interview-locked-person-note">
        {lockedPersonNote(subjectName)}
      </Text>

      <View style={styles.visibilityRow}>
        {AUDIENCE_CHOICES.map((choice) => {
          const active = visibility === choice && !hasOtherChoice;
          return (
            <TouchableOpacity
              key={choice}
              testID={`interview-visibility-${choice}`}
              style={[styles.visibilityChip, active && styles.visibilityChipActive]}
              onPress={() => onVisibilityChange(choice)}
            >
              <Text style={[styles.visibilityChipText, active && styles.visibilityChipTextActive]}>
                {VISIBILITY_CONFIG[choice].label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 071 T014 (FR-015): one row replaces "Add people" and opens the 058 sheet. Choosing
          saves nothing here; the choice is only held until Save. */}
      <TouchableOpacity
        testID="interview-audience-row"
        style={styles.addPeopleButton}
        onPress={onOpenSheet}
        accessibilityRole="button"
      >
        <Ionicons name="people-outline" size={16} color={palette.primaryText} />
        <Text style={styles.addPeopleText}>A group or specific people</Text>
        <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
      </TouchableOpacity>
      {summary && (
        <Text style={styles.audienceLockedNote} testID="interview-audience-summary">{summary}</Text>
      )}
    </View>
  );
});

/**
 * Navigation buttons
 */
const NavigationButtons = memo(({
  canGoBack,
  isLastQuestion,
  nextLabel,
  nextDisabled,
  onBack,
  onNext,
  onFinish,
  onSkip,
}) => {
    const styles = useStyles();
    const { palette } = useLook();
    return (
  <View style={styles.navigationContainer}>
    <TouchableOpacity
      style={[styles.navButton, styles.backButton, !canGoBack && styles.navButtonDisabled]}
      onPress={onBack}
      disabled={!canGoBack}
      testID="interview-back-button"
    >
      <Ionicons name="arrow-back" size={24} color={canGoBack ? palette.text : palette.textSecondary} />
      <Text style={[styles.navButtonText, !canGoBack && styles.navButtonTextDisabled]}>
        Back
      </Text>
    </TouchableOpacity>

    <TouchableOpacity style={styles.skipButton} onPress={onSkip} testID="interview-skip-button">
      <Text style={styles.skipButtonText}>Skip</Text>
    </TouchableOpacity>

    <TouchableOpacity
      style={[styles.navButton, styles.nextButton, nextDisabled && styles.navButtonDisabled]}
      onPress={isLastQuestion ? onFinish : onNext}
      disabled={nextDisabled}
      testID="interview-next-button"
    >
      <Text style={styles.nextButtonText}>
        {nextLabel}
      </Text>
      <Ionicons
        name={isLastQuestion ? 'checkmark' : 'arrow-forward'}
        size={24}
        color={palette.onPrimary}
      />
    </TouchableOpacity>
  </View>
);
  });

// The installed apps' preset, unchanged. In a phone browser it also names the format that browser
// can record (webm in Chrome, mp4 in iOS Safari), which the preset's fixed webm would miss.
const { mimeType: _presetMime, ...PRESET_WEB } = RecordingPresets.HIGH_QUALITY.web || {};
const INTERVIEW_RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  web: { ...PRESET_WEB, ...webRecordingOptions() },
};

/**
 * Main InterviewModeScreen component
 */
const InterviewModeScreen = () => {
  const styles = useStyles();
  const { palette } = useLook();
  const navigation = useNavigation();
  const route = useRoute();
  const { person, place, memory, questionCategory = 'general' } = route.params || {};

  const handleClose = useCallback(() => navigation.goBack(), [navigation]);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // contracts/screens.md "Story saved"/"Nothing recorded": once completion has answered, this
  // replaces the question flow entirely -- null | { kind: 'saved' } | { kind: 'nothing' }.
  const [outcome, setOutcome] = useState(null);

  // The finish step's own audience choice (053 T016, same default as web's T014: "Only me",
  // research R3's "nobody beyond the recorder, plus the owner always"). On the people path the
  // narrator arrives inside the picked list (the sheet merges `lockedIds`, 071 T014); on the
  // word paths the server adds them (only when connected).
  const [visibility, setVisibility] = useState(VisibilityOptions.PRIVATE);
  const [pickedPeopleIds, setPickedPeopleIds] = useState([]);
  // 071 T014: a named audience from the sheet ("Close family"), sent as such.
  const [namedKind, setNamedKind] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // What the sheet handed back, held until Save (US3-4: nothing is shared before then). Words
  // replace the chips' choice; a group or ticked people arrive with the narrator already merged
  // in by the sheet (`lockedIds`, research R5).
  const handleAudienceChosen = useCallback((choice) => {
    setSheetOpen(false);
    if (typeof choice === 'string') {
      setVisibility(choice);
      setPickedPeopleIds([]);
      setNamedKind(null);
    } else if (choice?.audienceKind) {
      setNamedKind(choice.audienceKind);
      setPickedPeopleIds([]);
    } else if (Array.isArray(choice?.sharedWith) && choice.sharedWith.length > 0) {
      setPickedPeopleIds(choice.sharedWith);
      setNamedKind(null);
    }
  }, []);

  // No invented fallback (FR-012): an interview opened with neither a person nor a memory has
  // nobody to address, rather than defaulting to somebody who does not exist.
  const subject = person || memory?.author || null;
  const subjectId = subject?.id || subject?.userId || null;
  const lockedIds = useMemo(() => (subjectId ? [subjectId] : []), [subjectId]);

  // expo-audio's recorder is a hook rather than a handle you create when recording starts,
  // so it is declared up front and driven from the handlers below.
  const recorder = useAudioRecorder(INTERVIEW_RECORDING_OPTIONS);

  // The server side of this interview. Answers used to live in component state and be
  // discarded on close; this is what makes them outlive the screen.
  const sessionRef = useRef(null);
  if (!sessionRef.current) {
    sessionRef.current = createInterviewSession({
      subject,
      place,
      // The memory being interviewed about. With it, finishing appends the story to that
      // entry rather than creating a second one beside the photographs it describes.
      targetEntryId: memory?.entryId || memory?.id,
      onError: setSaveError,
    });
  }

  // research R3/R12, contracts/api.md: the audience question is only ever asked for a new
  // entry -- the target belongs to someone else, or there is no target at all. Appending to the
  // recorder's own memory (046, unchanged) ignores the body server-side regardless, so this
  // screen does not bother building or showing one. `memory.isCurrentUser` is the same flag
  // `MemoryCard`/`MemoryDetailModal` already read to decide whose memory this is; a seeded mock
  // memory (no real entry id) can never take this branch -- the session never sends a
  // non-entry `targetEntryId`, so the server would create a new entry regardless.
  const appendingOwnMemory = isEntryId(memory?.entryId || memory?.id) && memory?.isCurrentUser === true;
  const showAudiencePicker = !appendingOwnMemory;

  // Get questions for this interview
  const questions = INTERVIEW_QUESTIONS[questionCategory] || INTERVIEW_QUESTIONS.general;
  const currentQuestion = questions[currentQuestionIndex];
  const totalQuestions = questions.length;
  const isLastQuestion = currentQuestionIndex === totalQuestions - 1;
  // '' on the installed apps and wherever the browser can record.
  const micUnavailable = microphoneUnavailableMessage();

  // Recording timer
  useEffect(() => {
    let interval;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  const handleStartRecording = async () => {
    setSaveError(null);
    try {
      // Phone browser (feature 076): no microphone to give -> say so; the answer can be typed.
      const unavailable = microphoneUnavailableMessage();
      if (unavailable) {
        setSaveError(unavailable);
        return;
      }

      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        // Say what happened rather than appearing to record and capturing nothing, which
        // is what this screen did before.
        setSaveError(microphoneDeniedMessage() || 'Microphone access was blocked. Allow it in Settings to record.');
        return;
      }

      // Recording is silent on an iPhone with the ringer switch off unless this is set.
      // The failure is invisible: the UI counts up and the file is empty.
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

      // Required before every recording: stop() invalidates the recorder. Skipping it
      // yields a uri that names no usable file, which is silent until the upload fails.
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
      setRecordingDuration(0);
    } catch (e) {
      setSaveError(e?.message || 'Could not start recording.');
    }
  };

  const handleStopRecording = async () => {
    setIsRecording(false);

    let uri = null;
    try {
      await recorder.stop();
      // Read after stop resolves; the uri is null until the file is finalised.
      uri = recorder.uri;
    } catch (e) {
      setSaveError(e?.message || 'Could not save that recording.');
      return;
    }

    // A button pressed and released captures nothing. An audio answer with no media
    // renders as a player that plays silence, which reads as a lost recording.
    if (!uri || recordingDuration <= 0) return;

    setBusy('Saving the recording...');
    try {
      // Uploaded now rather than at the end: the answers are worth keeping even if the
      // interview is abandoned, and a local file:// path means nothing to anyone else.
      const uploaded = await MediaApi.uploadMedia({ localUri: uri, type: 'audio' });
      const next = {
        ...answers,
        [currentQuestion.id]: {
          type: 'audio',
          url: uploaded.url,
          duration: recordingDuration,
        },
      };
      setAnswers(next);
      await sessionRef.current.persist(questions, next, photos);
    } catch (e) {
      setSaveError(e?.message || 'Could not upload that recording.');
    } finally {
      setBusy(null);
    }
  };

  const handlePlayback = async () => {
    const answer = answers[currentQuestion?.id];
    if (!answer?.url) return;

    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const sound = createAudioPlayer({ uri: answer.url });
      sound.play();
      // Freed once it finishes, rather than held open for the life of the screen.
      sound.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) sound.remove();
      });
    } catch (e) {
      setSaveError(e?.message || 'Could not play that recording.');
    }
  };

  const handleAddPhoto = async () => {
    setSaveError(null);
    try {
      const access = await photoAccess(ImagePicker);
      if (!access.ok) {
        setSaveError(access.message);
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.8,
      });
      if (result.canceled || !result.assets?.length) return;

      setBusy(result.assets.length === 1 ? 'Uploading photo...' : 'Uploading photos...');
      const uploaded = [];
      for (const asset of result.assets) {
        const media = await MediaApi.uploadMedia({ localUri: asset.uri, type: 'image' });
        uploaded.push({ url: media.url, uri: media.url });
      }

      const nextPhotos = [...photos, ...uploaded];
      setPhotos(nextPhotos);
      await sessionRef.current.persist(questions, answers, nextPhotos);
    } catch (e) {
      setSaveError(uploadFailureMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < totalQuestions - 1) {
      // Saved on the way past, not only at the end. An interview is a conversation and
      // conversations get interrupted -- a phone call, a tired eighty-year-old, the app
      // backgrounded. You cannot ask again next week and get the same words.
      sessionRef.current.persist(questions, answers, photos);
      setCurrentQuestionIndex(prev => prev + 1);
      setRecordingDuration(0);
    }
  };

  const handleBack = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  const handleSkip = () => {
    handleNext();
  };

  const handleFinish = async () => {
    setBusy('Saving the interview...');
    setSaveError(null);

    // Only ever built for a new entry (research R3): the picked individuals, or the chosen
    // built-in visibility when nobody was hand-picked. On the people path the narrator is already
    // inside `pickedPeopleIds` (sheet `lockedIds`); otherwise the server adds them (if connected).
    const audienceFields = showAudiencePicker
      ? (pickedPeopleIds.length > 0
        ? { audience: { kind: 'people', userIds: pickedPeopleIds } }
        : namedKind
          ? { audience: { kind: namedKind } }
          : { visibility })
      : undefined;

    const result = await sessionRef.current.complete(questions, answers, photos, audienceFields);
    setBusy(null);

    // Stay on the screen when it could not be saved. The answers are still here and a
    // retry costs one tap; closing would throw away a conversation that cannot be had
    // twice. `session.complete` already reported its own message via `onError`; this is the
    // exact contract wording (spec US3 scenario 4), shown regardless of what that message was.
    if (!result) {
      setSaveError(NOT_SAVED_TEXT);
      return;
    }

    setOutcome(result.journalEntryId ? { kind: 'saved' } : { kind: 'nothing' });
  };

  const hasCurrentAnswer = answers[currentQuestion?.id];

  // FR-012: an interview with nobody to address, rather than guessing a subject who does not
  // exist. Placed after every hook above so they are still called unconditionally.
  if (!subject) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton} testID="interview-close">
            <Ionicons name="close" size={28} color={palette.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.noSubjectContainer}>
          <Text style={styles.noSubjectText}>
            Choose whose memory of this place you want to ask about.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // contracts/screens.md "Story saved"/"Nothing recorded": the finish message replaces the
  // question flow entirely -- there are no more questions left to show, and the only way out
  // from here is the header's close button, same as every other state of this screen.
  if (outcome) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <IntervieweeHeader person={subject} place={place} onClose={handleClose} />
        <View style={styles.outcomeContainer}>
          <Text style={styles.outcomeText} testID="interview-outcome">
            {outcome.kind === 'saved' ? savedToText(place?.name || 'this place') : NOTHING_RECORDED_TEXT}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header with interviewee info */}
      <IntervieweeHeader person={subject} place={place} onClose={handleClose} />

      {/* Progress bar */}
      <ProgressBar current={currentQuestionIndex + 1} total={totalQuestions} />

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Question card */}
        <QuestionCard
          question={currentQuestion}
          questionNumber={currentQuestionIndex + 1}
        />

        {/* Answer interface - changes based on question type */}
        {/* Phone browser with no microphone: say so, and let the person type the answer (076 T029). */}
        {currentQuestion?.type === 'audio' && micUnavailable && (
          <>
            <Text testID="interview-mic-unavailable" style={styles.interviewError}>{micUnavailable}</Text>
            <TextAnswerInterface
              value={answers[currentQuestion.id]?.text || ''}
              onChange={(text) => setAnswers(prev => ({
                ...prev,
                [currentQuestion.id]: { type: 'text', text },
              }))}
            />
          </>
        )}
        {currentQuestion?.type === 'audio' && !micUnavailable && (
          <RecordingInterface
            isRecording={isRecording}
            duration={recordingDuration}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            onPlayback={handlePlayback}
            hasRecording={!!hasCurrentAnswer}
          />
        )}

        {(currentQuestion?.type === 'text' || currentQuestion?.type === 'year') && (
          <TextAnswerInterface
            value={answers[currentQuestion.id]?.text || ''}
            onChange={(text) => setAnswers(prev => ({
              ...prev,
              [currentQuestion.id]: { type: 'text', text },
            }))}
          />
        )}

        {/* Photo attachment */}
        <PhotoAttachment photos={photos} onAddPhoto={handleAddPhoto} />

        {/* 053 T016 (contracts/screens.md "Story finish"; research R3/R12): the finish step's
            own audience question, shown only on the last question and only for a new entry. */}
        {isLastQuestion && showAudiencePicker && (
          <AudienceStep
            subjectName={subject.firstName || subject.name || 'They'}
            visibility={visibility}
            namedKind={namedKind}
            pickedPeopleIds={pickedPeopleIds}
            onVisibilityChange={(choice) => {
              setVisibility(choice);
              setPickedPeopleIds([]);
              setNamedKind(null);
            }}
            onOpenSheet={() => setSheetOpen(true)}
          />
        )}

        {/* What the screen is doing, and what went wrong. Uploads and saves used to be
            entirely silent, so a failed recording looked identical to a saved one. */}
        {(busy || saveError) && (
          <Text
            testID="interview-status"
            style={saveError ? styles.interviewError : styles.interviewBusy}
          >
            {saveError || busy}
          </Text>
        )}
      </ScrollView>

      {/* Navigation */}
      <NavigationButtons
        canGoBack={currentQuestionIndex > 0}
        isLastQuestion={isLastQuestion}
        // spec US3 scenario 4: "Finish can be tried again" -- the same action, relabelled once
        // it has failed, the same way web's T014 button is.
        nextLabel={isLastQuestion ? (saveError ? 'Try again' : 'Finish') : 'Next'}
        nextDisabled={!!busy}
        onBack={handleBack}
        onNext={handleNext}
        onFinish={handleFinish}
        onSkip={handleSkip}
      />

      {/* 071 T014: the 058 sheet, mounted over this screen so a running recording survives.
          It saves nothing here; the narrator is locked in (FR-016). */}
      <SaveAudienceSheet
        visible={sheetOpen}
        // Opens ticked with the finish step's current choice (every chip is a sheet word); nothing
        // for ticked people, never the sheet's own Close family default.
        preSelected={pickedPeopleIds.length > 0 ? null : namedKind ?? visibility}
        onChoose={handleAudienceChosen}
        onDismiss={() => setSheetOpen(false)}
        lockedIds={lockedIds}
      />
    </SafeAreaView>
  );
};

const useStyles = makeStyles((p) => ({
  interviewBusy: {
    textAlign: 'center',
    color: p.textSecondary,
    fontSize: 13,
    marginTop: 12,
  },
  interviewError: {
    textAlign: 'center',
    color: p.recording,
    fontSize: 13,
    marginTop: 12,
    paddingHorizontal: 24,
  },
  container: {
    flex: 1,
    backgroundColor: p.backgroundBlue,
  },
  noSubjectContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  noSubjectText: {
    fontSize: 15,
    color: p.textSecondary,
    textAlign: 'center',
  },
  outcomeContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  outcomeText: {
    fontSize: 16,
    color: p.text,
    textAlign: 'center',
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: p.surface,
    borderBottomWidth: 1,
    borderBottomColor: p.lineGrey,
  },
  closeButton: {
    padding: 4,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: p.primary,
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: p.text,
  },
  headerSubtitle: {
    fontSize: 13,
    color: p.textSecondary,
  },
  helpButton: {
    padding: 4,
  },

  // Progress
  progressContainer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: p.surface,
  },
  progressBar: {
    height: 8,
    backgroundColor: p.lineGrey,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: p.successGreen,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: p.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },

  // Content
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
  },

  // Question card
  questionCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    padding: 24,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: p.lineGrey,
    alignItems: 'center',
  },
  questionNumber: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  questionNumberText: {
    fontSize: 18,
    fontWeight: '700',
    color: p.onPrimary,
  },
  questionText: {
    fontSize: 22,
    fontWeight: '600',
    color: p.text,
    textAlign: 'center',
    lineHeight: 30,
  },
  questionHint: {
    fontSize: 14,
    color: p.textSecondary,
    textAlign: 'center',
    marginTop: 8,
  },

  // Recording interface
  recordingContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  recordingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  recordingDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: p.recording,
  },
  recordingTime: {
    fontSize: 24,
    fontWeight: '600',
    color: p.recording,
  },
  recordingControls: {
    alignItems: 'center',
  },
  recordButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: p.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  recordButtonRecording: {
    backgroundColor: p.recordingFill,
    shadowColor: p.recordingFill,
  },
  recordingLabel: {
    fontSize: 14,
    color: p.textSecondary,
    marginTop: 12,
  },
  playbackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    padding: 12,
    backgroundColor: p.backgroundBlue,
    borderRadius: 12,
  },
  playbackText: {
    fontSize: 14,
    fontWeight: '500',
    color: p.primaryText,
  },

  // Text answer
  textAnswerContainer: {
    marginBottom: 24,
  },
  textAnswer: {
    backgroundColor: p.surface,
    borderRadius: 16,
    padding: 16,
    fontSize: 18,
    color: p.text,
    minHeight: 120,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: p.lineGrey,
  },

  // Photo section
  photoSection: {
    marginBottom: 24,
  },
  photoLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: p.textSecondary,
    marginBottom: 12,
  },
  photoRow: {
    flexDirection: 'row',
    gap: 12,
  },
  photoThumb: {
    width: 70,
    height: 70,
    borderRadius: 12,
    overflow: 'hidden',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  addPhotoButton: {
    width: 70,
    height: 70,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.primary,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: p.backgroundBlue,
  },
  addPhotoText: {
    fontSize: 11,
    color: p.primaryText,
    marginTop: 2,
  },

  // Audience step (053 T016)
  audienceSection: {
    marginBottom: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: p.lineGrey,
  },
  audienceHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: p.text,
    marginBottom: 4,
  },
  audienceLockedNote: {
    fontSize: 13,
    color: p.textSecondary,
    marginBottom: 12,
  },
  visibilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  visibilityChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: p.background,
    borderWidth: 1,
    borderColor: p.lineGrey,
  },
  visibilityChipActive: {
    backgroundColor: p.primaryText + '20',
    borderColor: p.primary,
  },
  visibilityChipText: {
    fontSize: 13,
    color: p.textSecondary,
    fontWeight: '500',
  },
  visibilityChipTextActive: {
    color: p.primaryText,
    fontWeight: '700',
  },
  addPeopleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    paddingVertical: 6,
  },
  addPeopleText: {
    fontSize: 14,
    color: p.primaryText,
    fontWeight: '600',
  },

  // Navigation
  navigationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 8,
    backgroundColor: p.surface,
    borderTopWidth: 1,
    borderTopColor: p.lineGrey,
    gap: 12,
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    gap: 6,
  },
  navButtonDisabled: {
    opacity: 0.5,
  },
  backButton: {
    backgroundColor: p.fillSubtle,
  },
  navButtonText: {
    fontSize: 15,
    fontWeight: '500',
    color: p.text,
  },
  navButtonTextDisabled: {
    color: p.textSecondary,
  },
  skipButton: {
    flex: 1,
    alignItems: 'center',
    padding: 14,
  },
  skipButtonText: {
    fontSize: 14,
    color: p.textSecondary,
  },
  nextButton: {
    backgroundColor: p.primary,
  },
  nextButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: p.onPrimary,
  },
}));

export default InterviewModeScreen;
