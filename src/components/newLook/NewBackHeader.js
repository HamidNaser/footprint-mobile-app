/**
 * 088 T007: the header of a full-screen New form: back arrow and the title in the script style.
 * The frame's `NewHeader` with no calendar, bell or picture.
 */
import React from 'react';

import { NewHeader } from '../../screenStyles/frame/NewHeader';

export function NewBackHeader({ title, onBack }) {
  return <NewHeader title={title} onBack={onBack} showCalendar={false} showIcons={false} />;
}

export default NewBackHeader;
