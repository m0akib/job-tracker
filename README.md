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

The Access check needs two values. The site answers 503 if either is missing:

| Name | Where it is set | Value |
|---|---|---|
| `ACCESS_TEAM_DOMAIN` | `vars` in `wrangler.jsonc` | `<team>.cloudflareaccess.com` |
| `ACCESS_AUD` | Worker secret in the Cloudflare dashboard | Application Audience (AUD) tag of the Access application |
