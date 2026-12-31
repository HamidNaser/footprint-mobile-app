/**
 * 084 T011 / 103 T003: the colours of the New screens' frame for the current look:
 * `screenStyleColours(look)`, memoised. No cover colour.
 */
import { useMemo } from 'react';

import { useLook } from '../../theme/LookProvider';
import { screenStyleColours } from '../../theme/screenStyleColours';

export function useFrameColours() {
  const { look } = useLook();
  return useMemo(() => screenStyleColours(look), [look]);
}

export default useFrameColours;
