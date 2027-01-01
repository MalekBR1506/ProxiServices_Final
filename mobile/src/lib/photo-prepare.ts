import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { fitInside, JOB_PHOTO_QUALITY } from './job-photos';
import { AVATAR_QUALITY, AVATAR_SIDE, squareCrop } from './profile-photo';

// Cuts a picture (camera or gallery) to the square in its middle, makes it AVATAR_SIDE px wide and
// compresses it to JPEG. Returns the uri of the new file, in the cache of the app.
//
// The square is measured on the picture as the manipulator loads it, not with the width and height
// of the picker: on some Android phones a portrait photo is stored rotated with an EXIF flag and the
// picker gives the size before the rotation, so the crop would land on the wrong part of the picture.
export async function prepareAvatar(picture: {
  uri: string;
  width: number;
  height: number;
}): Promise<string> {
  const loaded = await ImageManipulator.manipulate(picture.uri).renderAsync();
  const size = { width: loaded.width, height: loaded.height };
  const rendered = await ImageManipulator.manipulate(picture.uri)
    .crop(squareCrop(size))
    .resize({ width: AVATAR_SIDE, height: AVATAR_SIDE })
    .renderAsync();
  const saved = await rendered.saveAsync({ compress: AVATAR_QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}

// A photo of a job (before / after): the whole picture, its longest side at most 1280 px, compressed to
// JPEG. No crop: the whole room or the whole repair is kept.
export async function prepareJobPhoto(picture: {
  uri: string;
  width: number;
  height: number;
}): Promise<string> {
  const rendered = await ImageManipulator.manipulate(picture.uri)
    .resize(fitInside(picture))
    .renderAsync();
  const saved = await rendered.saveAsync({ compress: JOB_PHOTO_QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}
