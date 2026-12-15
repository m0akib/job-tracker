# Job tracker: implementation plan

A private kanban board for tracking job applications at `https://jobs.akibh.dev`.

## Decisions

| Topic | Decision |
|---|---|
| Users | One user, login through Cloudflare Access |
| Stages | Circular → Applied → Exam → Viva → Final → Closed |
| Closed outcomes | Selected, rejected or skipped |
| Storage | R2 only, private bucket `job-tracker` |
| Deployment | Cloudflare dashboard (Workers Builds) from the GitHub mirror's `main` |

## Stack

- Bun, Astro 7 (server output), TypeScript 7, Tailwind v4.
- `@astrojs/cloudflare` adapter, running as a Cloudflare Worker (not Pages).
- Interactive parts are plain Astro and TypeScript custom elements. No React.
- Theme copied from akiblog: colour tokens, fonts, buttons, hatch patterns, light/dark switch.
- Logic lives in `.ts` files so `tsc` checks it.

## Features

### Dashboard
- A strip above the board with the number of jobs in each stage and the totals for each outcome.
- Clicking a stage jumps to its column.

### Board
- One column per stage, scrolling sideways on small screens.
- Drag cards on desktop. Every card also has a "Move to" menu for touch and keyboard.
- Moving a card to Closed asks for the outcome.

### Card
- Name (required), short description, optional date (deadline or exam).
- Attachments: text notes, URLs (`http`/`https` only) and files.
- Files can be picked, dropped or pasted, up to 25 MB each.
- Images and PDFs open in the browser. Other types download.
- Deleting a card asks for confirmation and removes its files.

## Storage

| Key | Contents |
|---|---|
| `board.json` | Cards, order, notes, links and file details |
| `files/<cardId>/<fileId>` | Uploaded files |
| `backups/<YYYY-MM-DD>.json` | Board as it was before the first change of the day |

```ts
type Stage = "circular" | "applied" | "exam" | "viva" | "final" | "closed";
type Outcome = "selected" | "rejected" | "skipped";

type Attachment =
  | { id: string; type: "note"; text: string; createdAt: string }
  | { id: string; type: "link"; url: string; title?: string; createdAt: string }
  | { id: string; type: "file"; name: string; mime: string; size: number; createdAt: string };

interface Card {
  id: string;
  name: string;
  description: string;
  stage: Stage;
  outcome?: Outcome; // only when stage is "closed"
  date?: string;     // YYYY-MM-DD
  attachments: Attachment[];
  createdAt: string;
  updatedAt: string;
}

interface Board {
  version: 1;
  cards: Card[]; // array order is the order within each column
}
```

- **Conflicts:** writes are conditional on the ETag that was read. On a mismatch, read again and reapply the change.
- **Write limit:** R2 limits writes to the same key to about one per second. The client queues changes, and the server retries with a delay.
- **Uploads:** write the file first, then add it to the board. If the board write fails, delete the file.
- **Deletes:** update the board first, then delete the files, so the board never points at a missing file.

## Routes

| Route | Purpose |
|---|---|
| `GET /` | Dashboard and board |
| `POST /api/cards` | Create a card |
| `GET /api/board` | Latest board, read when returning to the tab |
| `PATCH /api/cards/:id` | Edit a card, its stage or its position |
| `DELETE /api/cards/:id` | Delete a card and its files |
| `POST /api/cards/:id/attachments` | Add a note or link |
| `PUT /api/cards/:id/files` | Upload one file |
| `DELETE /api/cards/:id/attachments/:attachmentId` | Delete an attachment |
| `GET /files/:cardId/:fileId` | View or download a file |

## Security

- Cloudflare Access protects `jobs.akibh.dev` and allows only the owner.
- Middleware also verifies the Access JWT (signature, issuer, audience). Missing configuration means every request is refused. The only bypass is the local dev server.
- `workers_dev` and preview URLs are off.
- **The bucket has no public access: no custom domain and no `r2.dev` URL.** A public domain would expose `board.json`, the backups and any file whose key is known, without login. Files are served only through the Worker.
- Requests that change data must come from the site's own origin.
- All input is validated on the server. User text is never inserted as HTML.
- Only an allowlist of image types and PDF is shown inline. Everything else, including HTML and SVG, downloads. Files are sent with `nosniff`.

## Build order

One branch and one Forgejo PR per step:

1. **`feat/foundation`**: app setup, theme, layout, Access check, Wrangler config.
2. **`feat/board`**: storage, cards, stages, moving, dashboard.
3. **`feat/attachments`**: notes, links, uploads, file viewing.

Each PR needs passing type checks, tests and build, plus a browser check at desktop and phone sizes. Automated tests cover board changes, write conflicts, input validation and the Access check.

## Deployment

Forgejo `main` → GitHub mirror → Cloudflare Workers Builds. There are no GitHub Actions workflows.

1. **Before the first deploy:** create a self-hosted Access application for `jobs.akibh.dev` that allows only the owner's email.
2. **After `feat/foundation` is merged:** in Workers & Pages, create a Worker from the GitHub repo with these settings:

| Setting | Value |
|---|---|
| Worker name | `job-tracker` (must match `wrangler.jsonc`) |
| Production branch | `main` |
| Build command | `bun run check && bun test && bun run build` |
| Deploy command | `bunx wrangler deploy` |
| Non-production branch builds | Off |

3. Add `ACCESS_AUD` as a Worker secret. `ACCESS_TEAM_DOMAIN` is in `wrangler.jsonc`. The site refuses every request until both are set.

`wrangler.jsonc` defines the R2 binding and the `jobs.akibh.dev` custom domain, so neither is added by hand.

## Not included

Search, reminders, multiple users, editable stages and importing from notice-board.
