/**
 * 082 T010: the Cards style's registration entry. Importing this folder registers it (registry.js:
 * one registerPlacesStyle call in the style's own folder, one import line in PlacesScreen).
 */
import { registerPlacesStyle } from '../registry';
import CardsStyleList from './CardsStyleList';

export { cardsCredits } from './cardsCredits';

export const cardsStyle = { id: 'cards', label: 'Cards', List: CardsStyleList };

registerPlacesStyle(cardsStyle);

export default cardsStyle;
