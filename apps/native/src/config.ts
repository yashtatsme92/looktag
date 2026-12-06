/** Production origin unless EXPO_PUBLIC_API_URL overrides it. */
const configured = process.env.EXPO_PUBLIC_API_URL?.trim();

export const API_URL = (configured && configured.length > 0 ? configured : "https://thelooktag.com").replace(
  /\/$/,
  "",
);
