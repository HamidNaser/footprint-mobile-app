/**
 * 082 T008 -- the Tree style's registration entry. The screen registers it with
 * `registerPlacesStyle(treeStyle)` (one import line in PlacesScreen's style registrations).
 */
import TreeStyleList from './TreeStyleList';

export const treeStyle = Object.freeze({ id: 'tree', label: 'Tree', List: TreeStyleList });

export { TreeStyleList };
export default treeStyle;
