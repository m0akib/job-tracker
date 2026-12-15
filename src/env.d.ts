// Set as Worker secrets in the Cloudflare dashboard, so `wrangler types` can't see them.
declare namespace Cloudflare {
  interface Env {
    ACCESS_TEAM_DOMAIN?: string;
    ACCESS_AUD?: string;
  }
}
