/**
 * YearMemoriesModal - Shows all memories from a specific year at a place
 * 
 * This is the main feature that shows "who was here in [year]" with
 * all their photos/videos.
 * 
 * Features:
 * - Year header with place name
 * - People who were here in this year
 * - Photo grid (tap to see full cards)
 * - View toggle: Grid / Feed
 * - "I was here too" action if user wasn't there
 * - Story prompts for memories with untold stories
 */

import React, { useState, memo, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  Modal,
  FlatList,
  Dimensions,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import MemoryCard from './MemoryCard';
import MemoryRequestCard from './MemoryRequestCard';
import MemoryDetailModal from './MemoryDetailModal';
import ThenNowComparison from './ThenNowComparison';
import { pickThenNow } from '../../utils/thenNow';
import { useLook } from '../../theme/LookProvider';
import { makeStyles } from '../../theme/makeStyles';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Theme colors

/**
 * People strip showing who was here this year
 */
const PeopleStrip = memo(({ people, onPersonPress }) => {
  const styles = useStyles();
  return (
    <View style={styles.peopleStrip}>
      <Text style={styles.peopleLabel}>Who was here:</Text>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.peopleList}
      >
        {people.map((person) => (
          <TouchableOpacity
            key={person.id}
            style={styles.personChip}
            onPress={() => onPersonPress?.(person)}
          >
            <Image source={{ uri: person.avatar }} style={styles.personAvatar} />
            <Text style={styles.personName}>
              {person.id === 'me' ? 'You' : person.firstName}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
});

/**
 * View toggle (Grid / Feed)
 */
const ViewToggle = memo(({ view, onViewChange }) => {
  const { palette } = useLook();
  const styles = useStyles();
  return (
    <View style={styles.viewToggle}>
      <TouchableOpacity
        style={[styles.toggleButton, view === 'grid' && styles.toggleButtonActive]}
        onPress={() => onViewChange('grid')}
      >
        <Ionicons 
          name="grid-outline" 
          size={18} 
          color={view === 'grid' ? palette.onPrimary : palette.textSecondary} 
        />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.toggleButton, view === 'feed' && styles.toggleButtonActive]}
        onPress={() => onViewChange('feed')}
      >
        <Ionicons 
          name="list-outline" 
          size={18} 
          color={view === 'feed' ? palette.onPrimary : palette.textSecondary} 
        />
      </TouchableOpacity>
    </View>
  );
});

/**
 * Grid view of memories. The grid variant draws no questions section, so none of the real-Hub
 * props are needed here.
 */
const MemoriesGrid = memo(({ memories, onMemoryPress }) => {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {memories.map((memory) => (
        <MemoryCard
          key={memory.id}
          memory={memory}
          variant="grid"
          onPress={onMemoryPress}
        />
      ))}
    </View>
  );
});

/**
 * Feed view of memories. `questionsForMemory`, when given, resolves each memory's real Hub
 * questions (053 T010) -- omitted, a memory just shows none (053 T018: no mock fallback left).
 */
const MemoriesFeed = memo(({
  memories, onMemoryPress, onStoryPromptPress, onAskAbout,
  questionsForMemory, onAnswerRealQuestion, onNotNowQuestion, questionBusyId, questionFailedId,
}) => {
  const styles = useStyles();
  return (
    <View style={styles.feed}>
      {memories.map((memory) => (
        <MemoryCard
          key={memory.id}
          memory={memory}
          variant="default"
          onPress={onMemoryPress}
          onStoryPromptPress={onStoryPromptPress}
          onAskAbout={onAskAbout}
          questions={questionsForMemory ? questionsForMemory(memory.entryId || memory.id) : undefined}
          onAnswerRealQuestion={onAnswerRealQuestion}
          onNotNowQuestion={onNotNowQuestion}
          questionBusyId={questionBusyId}
          questionFailedId={questionFailedId}
        />
      ))}
    </View>
  );
});

/**
 * Story prompts section
 */
const StoryPrompts = memo(({ memories, onPromptPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  const memoriesWithStories = memories.filter(m => m.hasStory);
  
  if (memoriesWithStories.length === 0) return null;

  return (
    <View style={styles.storyPromptsSection}>
      <View style={styles.storyPromptsHeader}>
        <Ionicons name="mic" size={20} color={palette.primaryText} />
        <Text style={styles.storyPromptsTitle}>Untold Stories</Text>
      </View>
      <Text style={styles.storyPromptsSubtitle}>
        Record the stories behind these memories
      </Text>
      {memoriesWithStories.map((memory) => (
        <TouchableOpacity
          key={memory.id}
          style={styles.storyPromptCard}
          onPress={() => onPromptPress?.(memory)}
        >
          <Image source={{ uri: memory.author.avatar }} style={styles.promptAvatar} />
          <View style={styles.promptContent}>
            <Text style={styles.promptText}>{memory.storyPrompt}</Text>
            <Text style={styles.promptAuthor}>
              Ask {memory.author.firstName}
            </Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={28} color={palette.primaryText} />
        </TouchableOpacity>
      ))}
    </View>
  );
});

/**
 * "I was here too" banner for adding your memory
 */
const IWasHereToo = memo(({ year, hasMyMemory, onPress }) => {
  const { palette } = useLook();
  const styles = useStyles();
  if (hasMyMemory) return null;

  return (
    <TouchableOpacity testID="year-i-was-here-too-banner" style={styles.iWasHereBanner} onPress={onPress}>
      <View style={styles.iWasHereIcon}>
        <Ionicons name="add" size={20} color={palette.onPrimary} />
      </View>
      <View style={styles.iWasHereContent}>
        <Text style={styles.iWasHereTitle}>Were you here in {year}?</Text>
        <Text style={styles.iWasHereSubtitle}>Add your photos and join the memories</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={palette.primaryText} />
    </TouchableOpacity>
  );
});

/**
 * Main YearMemoriesModal component
 */
const YearMemoriesModal = ({
  visible,
  place,
  year,
  onClose,
  onAddMemory,
  onStartInterview,
  // 053 T010: real Hub questions about a memory in this year, threaded down to every
  // `MemoryCard` / `MemoryDetailModal` this modal draws. `questionsForMemory` omitted means
  // none of them show any questions (053 T018: no mock fallback left).
  questionsForMemory,
  onAnswerRealQuestion,
  onNotNowQuestion,
  questionBusyId,
  questionFailedId,
  // 053 T024: forwarded straight to this modal's own MemoryDetailModal -- the caller owns
  // `place` and is what actually reloads it once the Hub confirms a recorded story is gone.
  onDeleted,
}) => {
  const { palette } = useLook();
  const styles = useStyles();
  const [viewMode, setViewMode] = useState('grid');
  // Internal navigation stack for this modal host. Each entry is a view we
  // layer over the year list (e.g. { type: 'memory' } or { type: 'ask' }).
  // Using one modal + swapped inline overlays avoids the blank-screen bug
  // caused by presenting/dismissing nested native <Modal>s at the same time.
  const [viewStack, setViewStack] = useState([]);
  const topView = viewStack[viewStack.length - 1] || null;

  const pushView = useCallback((view) => {
    setViewStack((s) => [...s, view]);
  }, []);
  const popView = useCallback(() => {
    setViewStack((s) => s.slice(0, -1));
  }, []);

  // Memories embedded in the live place detail for this year. No mock fallback left (053
  // T018) -- a year with none embedded just shows none.
  const memories = useMemo(() => {
    if (!place || !year) return [];
    const yearData = (place.years || []).find((y) => y.year === year);
    return yearData?.memories || [];
  }, [place, year]);

  // Every memory at this place, across all years -- what Then & Now compares (same shape
  // PlacesScreen's own `placeMemories` already builds). Independent of `year`/`memories` above:
  // the point of Then & Now is comparing two eras, not just this one.
  const placeMemories = useMemo(() => {
    const years = place?.years || [];
    return years.flatMap((y) => y.memories || []);
  }, [place]);
  const thenNowPair = useMemo(() => pickThenNow(placeMemories), [placeMemories]);

  // Get unique people
  const people = useMemo(() => {
    const peopleMap = {};
    memories.forEach(m => {
      if (!peopleMap[m.author.id]) {
        peopleMap[m.author.id] = m.author;
      }
    });
    return Object.values(peopleMap);
  }, [memories]);

  // Check if user has memory this year
  const hasMyMemory = useMemo(() => {
    return memories.some(m => m.isCurrentUser);
  }, [memories]);

  const handlePersonPress = useCallback((person) => {
    // Could filter to show only that person's memories
    console.log('Person pressed:', person.name);
  }, []);

  // Open the full memory reader when a card is tapped.
  //
  // Review fix (whole-branch review, Important 1): this used to ALSO call a parent-supplied
  // `onMemoryPress`, which is how `PlacesScreen` mounted its own `MemoryDetailModal` on top of
  // this one for the same tap -- two readers for one memory, with only this modal's own copy
  // ever visible (its native `<Modal>` draws above the other's plain overlay), so the hidden one
  // was pure dead weight carrying its own "Delete this story" button for a story that might
  // already be gone via the visible copy. This modal's own view stack is the only state a tap
  // here needs to change.
  const handleMemoryPress = useCallback((memory) => {
    pushView({ type: 'memory', memory });
  }, [pushView]);

  // Then & Now, reached from this modal's own reader (its pill button, or its share sheet's row)
  // -- another layer on the same view stack, never `PlacesScreen`'s `showThenNow` (review fix:
  // that state lived one level too high for this flow to ever reach, which is why the share
  // sheet's "Then & Now" row rendered here but did nothing).
  const handleThenNow = useCallback(() => {
    pushView({ type: 'thenNow' });
  }, [pushView]);

  const handleStoryPromptPress = useCallback((memory) => {
    onStartInterview?.(memory);
  }, [onStartInterview]);

  // Handle "Ask about this" - layers the request sheet over the current view.
  const handleAskAbout = useCallback((memory) => {
    pushView({ type: 'ask', memory });
  }, [pushView]);

  // 053 T005: "Ask for a memory" on the year header itself -- not about any one memory
  // (aboutEntryId stays unset), the phone counterpart of the place-header button.
  const handleAskForMemory = useCallback(() => {
    pushView({ type: 'ask', memory: null });
  }, [pushView]);

  if (!place || !year) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={palette.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>{place.name}</Text>
            <Text style={styles.headerYear}>{year}</Text>
          </View>
          <View style={styles.headerRight}>
            {/* "Ask for a memory" on the year header itself (contracts/screens.md). */}
            <TouchableOpacity
              style={styles.askHeaderButton}
              onPress={handleAskForMemory}
              testID="year-ask-for-memory-button"
              accessibilityRole="button"
              accessibilityLabel="Ask for a memory"
            >
              <Ionicons name="help-circle-outline" size={20} color={palette.primaryText} />
            </TouchableOpacity>
            <ViewToggle view={viewMode} onViewChange={setViewMode} />
          </View>
        </View>

        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* People strip */}
          <PeopleStrip people={people} onPersonPress={handlePersonPress} />

          {/* "I was here too" banner */}
          <IWasHereToo 
            year={year} 
            hasMyMemory={hasMyMemory} 
            onPress={() => onAddMemory?.(place, year)} 
          />

          {/* Story prompts (if any) */}
          <StoryPrompts 
            memories={memories} 
            onPromptPress={handleStoryPromptPress} 
          />

          {/* Memories */}
          <View style={styles.memoriesSection}>
            <Text style={styles.memoriesTitle}>
              {memories.length} {memories.length === 1 ? 'Memory' : 'Memories'}
            </Text>
            
            {viewMode === 'grid' ? (
              <MemoriesGrid 
                memories={memories} 
                onMemoryPress={handleMemoryPress} 
              />
            ) : (
              <MemoriesFeed
                memories={memories}
                onMemoryPress={handleMemoryPress}
                onStoryPromptPress={handleStoryPromptPress}
                onAskAbout={handleAskAbout}
                questionsForMemory={questionsForMemory}
                onAnswerRealQuestion={onAnswerRealQuestion}
                onNotNowQuestion={onNotNowQuestion}
                questionBusyId={questionBusyId}
                questionFailedId={questionFailedId}
              />
            )}
          </View>

          {/* Bottom padding */}
          <View style={{ height: 40 }} />
        </ScrollView>

        {/* Memory Detail (full reader) - inline overlay, no nested Modal */}
        {topView?.type === 'memory' && (
          <MemoryDetailModal
            memory={topView.memory}
            place={place}
            placeMemories={placeMemories}
            onThenNow={handleThenNow}
            onClose={popView}
            onAsk={handleAskAbout}
            onStartInterview={(memory) => {
              setViewStack([]);
              handleStoryPromptPress(memory);
            }}
            questions={questionsForMemory ? questionsForMemory(topView.memory?.entryId || topView.memory?.id) : undefined}
            onAnswerRealQuestion={onAnswerRealQuestion}
            onNotNowQuestion={onNotNowQuestion}
            questionBusyId={questionBusyId}
            questionFailedId={questionFailedId}
            onDeleted={onDeleted}
          />
        )}

        {/* Then & Now -- another layer on this modal's own view stack (review fix, Important
            1), never `PlacesScreen`'s. */}
        {topView?.type === 'thenNow' && thenNowPair && (
          <ThenNowComparison
            thenMemory={thenNowPair.then}
            nowMemory={thenNowPair.now}
            placeName={place?.name}
            onClose={popView}
          />
        )}

        {/* Ask for a memory -- inline overlay (no nested Modal); real send, real people
            (053 T005). `topView.memory` is set when opened from "Ask about this" on one
            memory, unset from the year header's own "Ask for a memory". */}
        {topView?.type === 'ask' && (
          <MemoryRequestCard
            visible
            place={place}
            memory={topView.memory}
            onClose={popView}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
};

const useStyles = makeStyles((p) => ({
  container: {
    flex: 1,
    backgroundColor: p.backgroundBlue,
  },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: p.text,
  },
  headerYear: {
    fontSize: 24,
    fontWeight: '700',
    color: p.primaryText,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  askHeaderButton: {
    padding: 4,
  },

  // View toggle
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: p.fillOnPanel,
    borderRadius: 8,
    padding: 2,
  },
  toggleButton: {
    padding: 6,
    borderRadius: 6,
  },
  toggleButtonActive: {
    backgroundColor: p.primary,
  },

  // Content
  content: {
    flex: 1,
  },

  // People strip
  peopleStrip: {
    paddingVertical: 12,
    backgroundColor: p.surface,
  },
  peopleLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: p.textSecondary,
    paddingHorizontal: 16,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  peopleList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  personChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.fillGreyOnPanel,
    paddingVertical: 6,
    paddingHorizontal: 10,
    paddingRight: 14,
    borderRadius: 20,
    gap: 8,
  },
  personAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: p.surfaceEdge,
  },
  personName: {
    fontSize: 13,
    fontWeight: '500',
    color: p.text,
  },

  // "I was here too" banner
  iWasHereBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    padding: 14,
    backgroundColor: p.surface,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: p.primary,
    borderStyle: 'dashed',
  },
  iWasHereIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: p.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iWasHereContent: {
    flex: 1,
    marginLeft: 12,
  },
  iWasHereTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: p.text,
  },
  iWasHereSubtitle: {
    fontSize: 12,
    color: p.textSecondary,
    marginTop: 2,
  },

  // Story prompts section
  storyPromptsSection: {
    margin: 16,
    padding: 16,
    backgroundColor: p.yearTint,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: p.yearEdge,
  },
  storyPromptsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  storyPromptsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: p.text,
  },
  storyPromptsSubtitle: {
    fontSize: 12,
    color: p.textSecondary,
    marginBottom: 12,
  },
  storyPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: p.surface,
    borderRadius: 10,
    padding: 10,
    marginTop: 8,
  },
  promptAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: p.lineGrey,
  },
  promptContent: {
    flex: 1,
    marginLeft: 10,
  },
  promptText: {
    fontSize: 13,
    fontWeight: '500',
    color: p.text,
  },
  promptAuthor: {
    fontSize: 11,
    color: p.primaryText,
    marginTop: 2,
  },

  // Memories section
  memoriesSection: {
    padding: 16,
  },
  memoriesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: p.textSecondary,
    marginBottom: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  // Grid
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  // Feed
  feed: {
    gap: 0,
  },

}));

export default YearMemoriesModal;
