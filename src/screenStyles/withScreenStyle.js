/**
 * 084 T004 -- `withScreenStyle(id, ClassicScreen)`: one screen that draws Classic or New.
 *
 * Call it at module level only (a wrapper made inside a render would be a new component type
 * every time and remount the screen). It passes the same props, so `navigation` and `route` reach
 * the New screen as they reach Classic. While the local choice is still being read it draws
 * nothing (no Classic flash). It keeps the Classic component's `displayName`, which navigator
 * tests and wrappers such as `withCaptureFab` read.
 */

import React from 'react';

import { getNewScreen } from './registry';
import { useScreenStyle } from './useScreenStyle';

export function withScreenStyle(id, ClassicScreen) {
  function ScreenWithStyle(props) {
    const style = useScreenStyle(id);
    if (style === null) return null;
    if (style === 'new') {
      const New = getNewScreen(id)?.Screen;
      if (New) return <New {...props} />;
    }
    return <ClassicScreen {...props} />;
  }
  ScreenWithStyle.displayName = ClassicScreen.displayName || ClassicScreen.name || 'Screen';
  return ScreenWithStyle;
}

export default withScreenStyle;
