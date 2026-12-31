/**
 * 084 T011: the colours of the New screens' frame for the current look and the cover colour.
 * `screenStyleColours(look, cover)`, memoised. The colours depend on the cover, so frame parts
 * pass them as inline style objects; `makeStyles` (cached per look only) cannot hold them.
 */
import { useMemo } from 'react';

import { useLook } from '../../theme/LookProvider';
import { useCoverColour } from '../../hooks/useCoverColour';
import { screenStyleColours } from '../../theme/screenStyleColours';

export function useFrameColours() {
  const { look } = useLook();
  const cover = useCoverColour();
  return useMemo(() => screenStyleColours(look, cover), [look, cover]);
}

export default useFrameColours;
