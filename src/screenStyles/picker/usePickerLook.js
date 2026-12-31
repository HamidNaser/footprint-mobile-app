/**
 * 084 T019 -- the colours of the restyled Screen styles picker (brief "Screen styles picker").
 *
 * `{ c, text, row, rowLine, previewFill, previewLine, onButton }`: `c` is the cover colour (the
 * picked row's border and the button fill), `text` the panel text, the rest
 * `screenStyleColours(look, c).picker`. Used only once a New screen is registered (research R9);
 * until then the picker keeps today's palette look.
 */
import { useMemo } from 'react';

import { useCoverColour } from '../../hooks/useCoverColour';
import { useFrameColours } from '../frame/useFrameColours';

export function usePickerLook() {
  const c = useCoverColour();
  const colours = useFrameColours();
  return useMemo(() => ({ c, text: colours.panel.text, ...colours.picker }), [c, colours]);
}

export default usePickerLook;
