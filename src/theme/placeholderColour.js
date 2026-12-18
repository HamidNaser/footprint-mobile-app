/**
 * 059 T022: the colour for a TextInput's `placeholderTextColor`.
 *
 * White passes none: each platform keeps its own default hint colour (iOS's translucent grey,
 * Android's hint grey), exactly as before the looks existed (FR-002). Only Dark needs a colour,
 * because the platform's grey vanishes on a dark panel.
 *
 *   const { look, palette } = useLook();
 *   <TextInput placeholder="..." placeholderTextColor={placeholderColour({ look, palette })} />
 */
export function placeholderColour({ look, palette }) {
  return look === 'dark' ? palette.placeholderSystem : undefined;
}
