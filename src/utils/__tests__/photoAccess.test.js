// Feature 076 T027: where the photo library is asked for, the browser has its own chooser instead
// of a permission, and a file it cannot read gets the plain message.
jest.mock('../../web/abilities', () => ({
  checkAbility: jest.fn(() => ({ ability: 'library', available: true, message: '' })),
  fileUnreadableMessage: () => 'Unreadable file.',
}));
const { checkAbility } = require('../../web/abilities');
const { photoAccess, uploadFailureMessage, BLOCKED_MESSAGE } = require('../photoAccess');
const UNREADABLE_PHOTO_MESSAGE = 'Unreadable file.';

describe('photoAccess', () => {
  it('on the phone asks for permission and passes on a yes', async () => {
    const ImagePicker = { requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })) };
    expect(await photoAccess(ImagePicker, 'ios')).toEqual({ ok: true });
  });
  it('on the phone says the old blocked message on a no', async () => {
    const ImagePicker = { requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: false })) };
    expect(await photoAccess(ImagePicker, 'android')).toEqual({ ok: false, message: BLOCKED_MESSAGE });
  });
  it('in the browser never asks for permission, and goes straight on', async () => {
    const ImagePicker = { requestMediaLibraryPermissionsAsync: jest.fn() };
    expect(await photoAccess(ImagePicker, 'web')).toEqual({ ok: true });
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });
  it('in the browser gives the shared message when photos cannot be opened', async () => {
    checkAbility.mockReturnValueOnce({ ability: 'library', available: false, message: 'Pick a photo instead.' });
    expect(await photoAccess({}, 'web')).toEqual({ ok: false, message: 'Pick a photo instead.' });
  });
});

describe('uploadFailureMessage', () => {
  it('in the browser says the plain message for a file that could not be read', () => {
    expect(uploadFailureMessage({ code: 'FILE_NOT_FOUND', message: 'File not found' }, 'web')).toBe(UNREADABLE_PHOTO_MESSAGE);
  });
  it('otherwise keeps the error text, or the old fallback', () => {
    expect(uploadFailureMessage({ message: 'Network down' }, 'web')).toBe('Network down');
    expect(uploadFailureMessage({}, 'ios')).toBe('Could not add that photo.');
    expect(uploadFailureMessage({ code: 'FILE_NOT_FOUND', message: 'File not found' }, 'ios')).toBe('File not found');
  });
});
