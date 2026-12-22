import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { AVATAR_QUALITY, AVATAR_SIDE, squareCrop } from './profile-photo';

// Cuts a picture (camera or gallery) to the square in its middle, makes it AVATAR_SIDE px wide and
// compresses it to JPEG. Returns the uri of the new file, in the cache of the app.
export async function prepareAvatar(picture: {
  uri: string;
  width: number;
  height: number;
}): Promise<string> {
  const rendered = await ImageManipulator.manipulate(picture.uri)
    .crop(squareCrop(picture))
    .resize({ width: AVATAR_SIDE, height: AVATAR_SIDE })
    .renderAsync();
  const saved = await rendered.saveAsync({ compress: AVATAR_QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}
