# Job Tracker

A private kanban board for job applications, at `jobs.akibh.dev`. The design and roadmap are in [plan/plan1.md](plan/plan1.md).

```bash
bun install
bun run dev      # local server, no login, local R2
bun run check    # types
bun test
bun run build
```

`bun run preview` runs the production build. It enforces the Access check, so it refuses requests without a valid token.

## Dependencies

Keep `@astrojs/cloudflare` on v14. v15 no longer reads `wrangler.jsonc` and needs a migration to Cloudflare's `cf` config first.

## Deployment

Cloudflare Workers Builds deploys `main` from the GitHub mirror. The build settings are in the plan.

The site answers 503 until these Worker secrets are set:

| Secret | Value |
|---|---|
| `ACCESS_TEAM_DOMAIN` | `<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | Application Audience (AUD) tag of the Access application |
