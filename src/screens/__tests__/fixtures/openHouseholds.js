/**
 * 078 FR-003/FR-004: on Family Branch the households after the first start closed. Opens each
 * closed household the way a person would, by tapping its row (which selects nobody), so a test
 * can reach every person's row.
 *
 * Lives under `__tests__/fixtures/`, which jest.config.js ignores as a test path.
 */
import { act } from 'react-test-renderer';

/** The household rows' pressables (the outermost node carrying the onPress, once each). */
export const householdToggles = (root) => root.root.findAll((n) => n.props?.testID === 'household-toggle'
  && typeof n.props.onPress === 'function'
  && !(n.parent && n.parent.props?.onPress === n.props.onPress));

export async function openHouseholds(root) {
  for (const t of householdToggles(root)) {
    if (!t.props.accessibilityState?.expanded) await act(async () => { t.props.onPress(); });
  }
}

export default openHouseholds;
