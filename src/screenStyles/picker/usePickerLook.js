/**
 * 084 T019 -- the colours of the restyled Screen styles picker (brief "Screen styles picker").
 *
 * `{ c, text, row, rowLine, previewFill, previewLine, onButton }`: `c` is the fixed accent (the
 * picked row's border and the button fill), `text` the panel text, the rest
 * `screenStyleColours(look).picker`. Used only once a New screen is registered (research R9);
 * until then the picker keeps today's palette look.
 */
import { useMemo } from 'react';

import { useFrameColours } from '../frame/useFrameColours';

export function usePickerLook() {
  const colours = useFrameColours();
  return useMemo(() => ({ c: colours.te.chosenEdge, text: colours.panel.text, ...colours.picker }), [colours]);
}

export default usePickerLook;
