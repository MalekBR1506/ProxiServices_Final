// PLACEHOLDERS: values the home screen cannot know yet. Each one is replaced when its source exists.
// They are all in this one file so nothing fake hides inside a component.

// First name of the signed-in user. Replace with the user from the auth session (Malek's M7).
export const PLACEHOLDER_FIRST_NAME = 'Malek';

// The user's area, shown in the top bar. Replace with the location chosen by the user (expo-location).
export const PLACEHOLDER_CITY = 'Ben Arous';

// The three trust numbers. Replace with real figures from the API when it can give them.
export const PLACEHOLDER_TRUST_STATS = {
  verifiedCraftsmen: 1240,
  averageRating: 4.8,
  responseMinutes: 15,
} as const;
