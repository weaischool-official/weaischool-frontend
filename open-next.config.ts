import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No ISR or server cache in this app (all pages are client-side), so the default config is enough.
export default defineCloudflareConfig({});
