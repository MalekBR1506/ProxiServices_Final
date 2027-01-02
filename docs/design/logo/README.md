# Depanini logo pack

Colours: olive ink `#2C321C`, terracotta `#B5562F`, sand `#F3ECE2`, night `#1B1E13`.

## app/ (copied to mobile/assets/images/, with the prefix `depanini-`)

The files are in `mobile/assets/images/` under **new names** (`depanini-icon.png`...). The current icon files are not
overwritten yet and `mobile/app.json` still points to them. `node scripts/rename-depanini.mjs --apply` changes
`app.json` (name, icon, Android adaptive icon, splash, notification icon) to use the new files.

| File | Size | Use |
|---|---|---|
| depanini-icon.png | 1024 × 1024, no transparency | iOS and default app icon |
| depanini-adaptive-icon.png | 1024 × 1024, transparent | Android adaptive icon (foreground) |
| depanini-adaptive-icon-monochrome.png | 1024 × 1024, white | Android 13+ themed icon |
| depanini-splash-icon.png | 1024 × 1024, transparent | Splash screen image (on terracotta) |
| depanini-notification-icon.png | 96 × 96, white | Android notification icon |
| depanini-favicon.png | 48 × 48 | Web favicon |

app.json (only the parts that change):

```json
{
  "expo": {
    "name": "Depanini",
    "icon": "./assets/images/depanini-icon.png",
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/images/depanini-adaptive-icon.png",
        "monochromeImage": "./assets/images/depanini-adaptive-icon-monochrome.png",
        "backgroundColor": "#B5562F"
      }
    },
    "web": { "favicon": "./assets/images/depanini-favicon.png" },
    "plugins": [
      ["expo-splash-screen", {
        "image": "./assets/images/depanini-splash-icon.png",
        "imageWidth": 220,
        "resizeMode": "contain",
        "backgroundColor": "#B5562F",
        "dark": { "image": "./assets/images/depanini-splash-icon.png", "backgroundColor": "#B5562F" }
      }],
      ["expo-notifications", { "icon": "./assets/images/depanini-notification-icon.png", "color": "#B5562F" }]
    ]
  }
}
```

In Expo Go the icon and splash show only in real builds; in Expo Go you see Expo's own.

## svg/ (this folder, `docs/design/logo/`)

| File | Use |
|---|---|
| depanini-symbol.svg | the clock symbol, 40 px and more |
| depanini-symbol-small.svg | simplified symbol, under 40 px (headers, tabs) |
| depanini-symbol-white.svg | symbol on dark backgrounds |
| depanini-logo-stacked.svg | symbol above the name (welcome screen) |
| depanini-logo-stacked-on-terracotta.svg | same, on terracotta (launch screen) |
| depanini-name-signature.svg / -white | the name with the wrench "d" and clock "a" (big sizes only) |
| depanini-name-plain.svg | the clean name (small sizes, body of the app) |
| depanini-logo-horizontal.svg / -white | symbol + clean name in one line (headers, documents) |

Rules: keep a margin around the logo at least the height of the "x"; never stretch, recolour or add effects; the signature name only from 120 px wide.
