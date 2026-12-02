---
name: proxiservice-media
description: Use when showing photos or videos in the ProxiService app (provider photos, review photos, category images, hero videos) or when adding new media files. Covers expo-image, expo-video, sizes, grading, uploads and licences.
---

# Photos and videos

`expo-image` is already installed. `expo-video` and `expo-image-manipulator` are **not** installed yet: they
work in Expo Go, but **ask before installing** them (`npx expo install <package>`), like any package.

## Showing photos

- Always `expo-image` (`<Image>` from `expo-image`), never the React Native `Image`. For a person's photo or
  initials use the UI kit `Avatar`.
- `contentFit="cover"`, a `placeholder` colour (`theme.colors.surfaceAlt`) or a blurhash when the API sends one, `transition={300}`.
- `cachePolicy="memory-disk"` for lists.
- Give every image a fixed aspect ratio box so the layout does not jump.
- `accessibilityLabel` for meaningful photos (a provider's work); `accessible={false}` for decorative ones.

## Grade (keeps all photos in the same warm look)

The design grades photos: saturate 0.82, contrast 1.04, sepia 0.08. In the app, apply it to bundled images when exporting them (not at runtime). User-uploaded photos are shown as they are.

## Bundled assets

- Put them in `mobile/assets/images/` and `mobile/assets/videos/`, named `kebab-case` by subject (`category-plumbing.jpg`).
- Photos: JPG, longest side 1080 px for heroes, 720 px for cards, quality 72, under 200 KB each.
- Videos: MP4 H.264, 720p, 5 to 8 s seamless loop, no audio, under 1 MB each. At most 3 bundled videos in the app.
- Sources: Pexels, Unsplash (free licence) and Mixkit videos (Mixkit licence) only. Add each file with its source URL to `docs/design/media-credits.md` (create it with the first asset).

## Videos

- `expo-video` (ask before installing): `useVideoPlayer(source, p => { p.loop = true; p.muted = true; p.play(); })`, `<VideoView contentFit="cover" nativeControls={false} />`.
- Show a poster image under the video until it plays.
- Pause when the screen loses focus and when reduce motion is on (`useReduceMotion()` from `@/lib/motion`; show the poster only).
- Never autoplay more than one video on screen.

## Uploads (review photos, provider gallery)

- `expo-image-picker` (ask before installing), then resize/compress with `expo-image-manipulator` (ask before installing; max 1600 px, JPEG 0.7) before upload.
- Ask permission only when the user taps "add photo", with a sentence saying why.
- Limits from the API contract (`docs/api-contract.md`: max photos per review, size cap); show the error under the field if exceeded.
