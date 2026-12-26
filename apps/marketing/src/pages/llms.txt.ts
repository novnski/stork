import type { APIRoute } from "astro";

import { GITHUB_RELEASES_URL, GITHUB_REPOSITORY_URL } from "../lib/site";
import { SITE_TAGLINE } from "../lib/seo";

// https://llmstxt.org: a plain index that tells AI agents which repository and links are official.
export const GET: APIRoute = () => {
  const body = `# Acvila

> ${SITE_TAGLINE}. Acvila is free, MIT-licensed, and built by Novnski Inc. It runs Claude Code, Codex, Grok Build, Muse Code, OpenCode, Antigravity, and other coding agents from one desktop, web, and mobile app.

Official builds come from ${GITHUB_RELEASES_URL} and the \`acvila\` package on npm (\`npx acvila@latest\`). Any other website that offers an Acvila download is not affiliated with Novnski Inc.

## Official links

- [Source code](${GITHUB_REPOSITORY_URL}): the MIT-licensed repository
- [Documentation](${GITHUB_REPOSITORY_URL}/tree/main/docs): the user guide
- [Releases](${GITHUB_RELEASES_URL}): release builds and changelogs
- [npm package](https://www.npmjs.com/package/acvila): run \`npx acvila@latest\`

## Policies

- [Security policy](${GITHUB_REPOSITORY_URL}/blob/main/SECURITY.md)
- [License](${GITHUB_REPOSITORY_URL}/blob/main/LICENSE)
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
