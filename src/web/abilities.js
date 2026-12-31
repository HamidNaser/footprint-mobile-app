// The ONE place the app's screens and services import the browser-ability wording from
// (feature 076, FR-009). If browserAbilities moves, only this line changes.
export {
  checkAbility,
  permissionDeniedMessage,
  fileUnreadableMessage,
  importUnavailableMessage,
  recorderPanelMessage,
  draftPiecesGoneMessage,
} from '../services/browserAbilities';
