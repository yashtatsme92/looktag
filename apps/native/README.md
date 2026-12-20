# Looktag for Expo

iPhone app: the feed, a look, email sign-in, the You tab, and Create. Create publishes a photo, title, caption, and piece pins through `/api/v1/looks`. It does not change the website. Prices are never shown.

## Run in Expo Go

1. Install Expo Go on the iPhone.
2. From this directory:

```bash
npm install
npx expo start
```

3. Scan the QR code with the iPhone camera. Expo Go opens the app.

The API defaults to `https://thelooktag.com`. To point at another server:

```bash
EXPO_PUBLIC_API_URL=https://example.com npx expo start
```

Sign-in is email and password only. The session token is stored in expo-secure-store and sent as `Authorization: Bearer` on `/api/auth` and `/api/v1`.

## Checks

```bash
npx tsc --noEmit
npm run lint
npm test
npx expo-doctor
```
