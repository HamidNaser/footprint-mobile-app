import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

// The Timeline variant context. Default null = Classic: every consumer draws
// exactly today's tree. The New look supplies its drawing parts through the
// provider; the provider owns which year or age was last opened in each tab
// (memory only, no storage).
const TimelineVariantContext = createContext(null);

const EMPTY_MARKS = { generations: null, sameYear: null, sameAge: null };

export function useTimelineVariant() {
  return useContext(TimelineVariantContext);
}

export function TimelineVariantProvider({ parts, children }) {
  const [marks, setMarks] = useState(EMPTY_MARKS);
  const lines = useRef({});

  const markOpened = useCallback((tab, period) => {
    setMarks((m) => (m[tab] === period ? m : { ...m, [tab]: period }));
  }, []);

  // First key seen for a tab is remembered; a different non-empty key clears
  // that tab's mark. An empty key is ignored.
  const syncLine = useCallback((tab, key) => {
    if (key === null || key === undefined || key === '') return;
    const before = lines.current[tab];
    lines.current[tab] = key;
    if (before !== undefined && before !== key) {
      setMarks((m) => (m[tab] === null ? m : { ...m, [tab]: null }));
    }
  }, []);

  const lastOpened = useCallback((tab) => (marks[tab] === undefined ? null : marks[tab]), [marks]);

  const value = useMemo(
    () => ({ ...parts, lastOpened, markOpened, syncLine }),
    [parts, lastOpened, markOpened, syncLine],
  );

  return <TimelineVariantContext.Provider value={value}>{children}</TimelineVariantContext.Provider>;
}
