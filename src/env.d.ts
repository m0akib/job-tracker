// Set as a Worker secret in the Cloudflare dashboard, so `wrangler types` can't see it.
declare namespace Cloudflare {
  interface Env {
    ACCESS_AUD?: string;
  }
}
