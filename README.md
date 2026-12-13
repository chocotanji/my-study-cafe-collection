# BeanThere – Study Café Collection

BeanThere is a static café directory and private collection app. Guests can browse, search and view the map. A Better Auth account is required to save cafés, edit profiles, upload photos and maintain favourites.

## Stack

- Plain HTML, CSS and JavaScript ES modules
- Express 5 on Netlify Functions through `serverless-http`
- MongoDB with the official `mongodb` driver; no Mongoose
- Better Auth with username/password and the MongoDB adapter
- Netlify Blobs for private café and profile photos
- Leaflet and OpenStreetMap

## Project layout

```text
backend/
  auth.js                  Better Auth configuration
  config/environment.js    Environment configuration
  database/                MongoDB and preference collections
  middleware/requireUser.js Auth-session middleware
  routes/                  Cafés, collection, preferences, profile and photos
  validation/              Hand-written validation and tests
frontend/
  index.html               Directory, search, map and collection
  login.html               Log-in page
  signup.html              Sign-up page
  profile.html             Profile editor
  header.js                Shared session-aware header
  script.js                Café directory behavior
  style.css                Shared BeanThere design styles
netlify.toml               Build, function bundling and `/api/*` routing
```

## Setup

Use Node.js 22 or newer.

```sh
npm install
npm test
```

Copy `.env.example` to `.env` and configure MongoDB. Add a generated Better Auth secret:

```dotenv
BETTER_AUTH_SECRET=<at-least-32-random-characters>
BETTER_AUTH_URL=http://localhost:3000
```

Use `http://localhost:8888` as `BETTER_AUTH_URL` for Netlify Dev. On Netlify, leave `BETTER_AUTH_URL` unset: the auth base URL is derived from the request and accepts the production site, deploy previews and branch deploys. Set `BETTER_AUTH_SECRET` in the Netlify environment variables; until it is set, a fallback key derived from `MONGODB_URI` is used and a warning is logged.

Sessions are carried by a cookie and, for browsers that block cookies (for example when the site is shown inside another page), by a session token. The server returns the token via Better Auth's bearer plugin; `frontend/auth-token.js` stores it in `localStorage` and sends it as an `Authorization: Bearer` header on API requests and protected image loads.

## Run locally

Plain Node server:

```sh
npm run dev
```

Open `http://localhost:3000`.

Netlify-compatible server, including photo uploads:

```sh
npm run dev:netlify
```

Open `http://localhost:8888`. Plain Node does not provide the Netlify Blobs environment, so photo upload routes return a clear message. Use Netlify Dev for avatar and café-photo features.

## API

| Method | Path | Authentication | Behavior |
| --- | --- | --- | --- |
| `GET` | `/api/cafes` | Public | List fixed café records |
| `GET` | `/api/cafes/search?terms=...` | Public | Search the fixed café directory |
| `ALL` | `/api/auth/*` | Better Auth | Sign-up, log-in, log-out and session endpoints |
| `GET` | `/api/collection` | Required | Read the user's saved cafés |
| `POST` | `/api/collection/:cafeId` | Required | Add a café profile |
| `DELETE` | `/api/collection/:cafeId` | Required | Delete a café profile and all of its photos |
| `PUT` | `/api/collection/:cafeId/location` | Required | Save a café map position |
| `GET` | `/api/preferences` | Required | Read café preferences |
| `PUT` | `/api/preferences/:cafeId` | Required | Save ratings, favourite, recommendation and notes |
| `PUT` | `/api/profile` | Required | Save display name and bio |
| `PUT` | `/api/profile/avatar` | Required | Upload/replace the owner's avatar |
| `DELETE` | `/api/profile/avatar` | Required | Remove the owner's avatar |
| `POST` | `/api/collection/:cafeId/photos` | Required | Add a photo to a café profile (up to 6) |
| `DELETE` | `/api/collection/:cafeId/photos/:photoId` | Required | Remove one photo from a café profile |
| `GET` | `/api/photos/avatars/:userId` | Required + owner | Read the owner's avatar |
| `GET` | `/api/photos/cafe/:cafeId` | Required + owner | List the photos on the owner's café profile |
| `GET` | `/api/photos/cafe/:cafeId/:photoId` | Required + owner | Read one photo from the owner's café profile |

Photo uploads use raw image bytes, not JSON/base64. Supported formats are JPEG, PNG and WebP. Each café profile holds up to 6 photos of up to 2 MB each; avatars are limited to 1 MB. The list of photo IDs is stored on the profile document (`photos`) and each image is its own blob; a profile's single photo from before galleries existed is kept and listed as its first photo. The server checks magic bytes and rejects SVG, GIF, PDF and mismatched content types.

## Profile fields

Accounts store only:

- Username (`username`, 3–30 letters, numbers, underscores or dots; unique, used to log in)
- Password managed by Better Auth
- Preferred name (`name`, 2–30 characters)
- Profile photo (`avatarKey`)
- Short bio (optional, at most 160 characters)

No email address is collected. Better Auth requires one internally, so sign-ups get a placeholder on the reserved `users.beanthere.invalid` domain. Accounts created before usernames existed can still log in with their email address.

Café profiles are keyed by `userId` and `cafeId`. Existing anonymous `sessionId` documents and the old index are not modified or deleted.

## Deploy to Netlify

Configure these environment variables in Netlify:

- `MONGODB_URI`
- `CAFE_DATABASE`
- `CAFE_COLLECTION`
- `USER_INPUT_DATABASE`
- `USER_INPUT_COLLECTION`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`

`BETTER_AUTH_SECRET` is sensitive. Database names are public configuration. The Netlify build keeps `@netlify/blobs`, Better Auth, the MongoDB adapter and Express available to the esbuild function bundle.
