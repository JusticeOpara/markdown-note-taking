# Markdown Notes API

A NestJS REST API for a markdown note-taking app: upload/save markdown notes,
check their grammar, render them to HTML, and manage them with versioning,
tags, full-text search, and shareable public links — all behind JWT auth.

## Stack

- **NestJS 10** (TypeScript)
- **MongoDB / Mongoose** — notes, versions, and users
- **JWT auth** (`@nestjs/jwt` + `passport-jwt`) — access + rotating refresh tokens
- **markdown-it** + **highlight.js** — markdown → HTML rendering with syntax
  highlighting and auto-generated heading anchors/TOC
- **write-good** + custom regex rules — offline grammar/style checking (no
  external API calls or API keys required)
- **@nestjs/throttler** — rate limiting on the grammar-check endpoint

## Getting started

```bash
npm install
cp .env.example .env   # then edit MONGODB_URI / JWT secrets as needed
npm run start:dev
```

The API is served under the `/api` prefix, e.g. `http://localhost:3000/api`.

You need a running MongoDB instance (local `mongod`, Docker, or Atlas) and to
set `MONGODB_URI` in `.env` accordingly.

## Auth

All note/grammar endpoints (except public shared-note viewing) require a
Bearer access token.

| Method | Route            | Description                                  |
|--------|------------------|-----------------------------------------------|
| POST   | `/api/auth/register` | Create an account, returns access + refresh tokens |
| POST   | `/api/auth/login`    | Log in, returns access + refresh tokens |
| POST   | `/api/auth/refresh`  | Exchange a refresh token for a new token pair (rotates the refresh token) |
| POST   | `/api/auth/logout`   | Revoke the stored refresh token (requires access token) |

Access tokens are short-lived (default 15m); refresh tokens are long-lived
(default 7d) and stored **hashed** on the user record, rotated on every use.

## Notes

| Method | Route                                | Description |
|--------|---------------------------------------|--------------|
| POST   | `/api/notes`                          | Save a note from raw markdown text (JSON body) |
| POST   | `/api/notes/upload`                   | Save a note from an uploaded `.md`/`.markdown` file (multipart) |
| GET    | `/api/notes`                          | List your notes — supports `?search=`, `?tag=`, `?page=`, `?limit=` |
| GET    | `/api/notes/:id`                      | Get a single note (raw markdown + metadata) |
| PATCH  | `/api/notes/:id`                      | Update title/tags/content — content changes create a new version |
| DELETE | `/api/notes/:id`                      | Delete a note |
| GET    | `/api/notes/:id/render`               | Get the rendered HTML + table of contents (cached, invalidated on edit) |
| GET    | `/api/notes/:id/versions`             | List all saved versions of a note |
| GET    | `/api/notes/:id/versions/:n`          | Get a specific version's content |
| POST   | `/api/notes/:id/versions/:n/revert`   | Revert to a previous version (creates a new version, keeps history) |
| POST   | `/api/notes/:id/share`                | Generate a public share token for the note |
| DELETE | `/api/notes/:id/share`                | Revoke a note's public share link |
| GET    | `/api/notes/shared/:shareToken`       | **Public**, no auth — view a shared note's rendered HTML |

`CreateNoteDto` body: `{ "title": string, "content": string, "tags"?: string[] }`

## Grammar checking

| Method | Route                | Description |
|--------|----------------------|--------------|
| POST   | `/api/grammar/check` | Check markdown text for style/grammar issues |

Body: `{ "content": "your markdown text..." }`

Response:
```json
{
  "issueCount": 2,
  "issues": [
    { "type": "style", "reason": "\"very\" can weaken meaning...", "text": "very", "index": 12, "offset": 4 },
    { "type": "grammar", "reason": "Repeated word: \"the\"", "text": "the the", "index": 40, "offset": 7 }
  ]
}
```

This endpoint is throttled to 10 requests/minute per client since grammar
checking runs synchronously in the request path.

## Design notes

- **Versioning** is stored as an embedded array on each note document, so
  history reads never need a join/second query. Reverting creates a *new*
  version rather than rewriting history.
- **Rendered HTML is cached** on the note document (`cachedHtml`/`cachedToc`)
  and only recomputed when `content` actually changes, similar in spirit to
  the disk-cache/`X-Cache` approach from the reverse-proxy CLI project.
- **Grammar checking is fully offline** (no third-party API key), using
  `write-good` for style issues plus small regex rules for repeated words,
  double spaces, and missing capitalization — this keeps the feature usable
  without network dependencies or rate-limit quotas from a third party.
- **Search** uses a MongoDB text index across `title`, `content`, and `tags`.
- **Sharing** issues a random opaque token (not the note's Mongo `_id`) so
  public links can't be enumerated.

## Possible next steps

- Queue-based/async grammar checking for very large notes
- Image/attachment uploads embedded in notes
- PDF export of rendered notes
