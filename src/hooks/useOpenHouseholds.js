import { useState, useRef, useEffect, useCallback } from 'react';
import { householdKeyOf } from '../components/family/households';

/**
 * 078 FR-004: which households are open -- screen-only state, never stored. At start the first is
 * open, and the selected person's household is open whenever Family shows (`visit` changes each time
 * the viewer comes back), so open/closed is never remembered between visits. Toggling selects nobody.
 */
export function useOpenHouseholds(households, selectedId, visit, firstOpen = true) {
  const selectedKey = householdKeyOf(households, selectedId);
  const startState = () => (selectedKey != null ? { [selectedKey]: true } : {});
  const [toggled, setToggled] = useState(startState);
  const lastVisit = useRef(visit);
  useEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    setToggled(startState());
  }, [visit]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstKey = households[0]?.key;
  const isOpen = useCallback((key) => (
    toggled[key] !== undefined ? toggled[key] : firstOpen && key === firstKey
  ), [toggled, firstKey, firstOpen]);
  const toggle = useCallback((key) => {
    setToggled((t) => {
      const now = t[key] !== undefined ? t[key] : firstOpen && key === firstKey;
      return { ...t, [key]: !now };
    });
  }, [firstKey, firstOpen]);
  return [isOpen, toggle];
}

export default useOpenHouseholds;
