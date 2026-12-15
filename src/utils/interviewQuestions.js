/**
 * Question templates for the Places interview flow (053 T016, research R11).
 *
 * Moved out of `src/data/placesData.js`, which otherwise still holds invented people and
 * memories (deleted in T018) -- this was the one real thing in that file, just misplaced
 * alongside the mock data. `InterviewModeScreen.js` reads it from here now.
 *
 * These are prompts the app asks, the same for everybody, and there is no backend that would
 * own them.
 */

export const INTERVIEW_QUESTIONS = {
  general: [
    { id: 'q1', text: 'What year did you visit this place?', type: 'year' },
    { id: 'q2', text: 'Who were you with?', type: 'people' },
    { id: 'q3', text: 'What was the occasion?', type: 'text' },
    { id: 'q4', text: 'What do you remember most about it?', type: 'audio' },
    { id: 'q5', text: 'Can you describe what it looked like back then?', type: 'audio' },
    { id: 'q6', text: 'Do you have any photos from this trip?', type: 'photo' },
  ],
  landmark: [
    { id: 'l1', text: 'Was this your first time seeing it?', type: 'boolean' },
    { id: 'l2', text: 'How did it make you feel?', type: 'audio' },
    { id: 'l3', text: 'How has it changed since then?', type: 'audio' },
  ],
  hometown: [
    { id: 'h1', text: 'How long did you live here?', type: 'text' },
    { id: 'h2', text: 'What was your favorite place in the neighborhood?', type: 'audio' },
    { id: 'h3', text: 'Tell me about your neighbors', type: 'audio' },
  ],
};

export default INTERVIEW_QUESTIONS;
