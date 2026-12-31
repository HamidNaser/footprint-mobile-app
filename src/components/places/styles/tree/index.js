/**
 * 082 T008 -- the Tree style's registration entry. Importing this folder registers it
 * (one registerPlacesStyle call here, one import line in PlacesScreen's style registrations).
 */
import { registerPlacesStyle } from '../registry';
import TreeStyleList from './TreeStyleList';

export const treeStyle = Object.freeze({ id: 'tree', label: 'Tree', List: TreeStyleList });

registerPlacesStyle(treeStyle);

export { TreeStyleList };
export default treeStyle;
