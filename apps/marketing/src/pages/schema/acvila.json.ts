import type { APIRoute } from "astro";

import { buildAcvilaProjectFileJsonSchema } from "@novnski/shared/acvilaProjectFile";

export const GET: APIRoute = () =>
  new Response(`${JSON.stringify(buildAcvilaProjectFileJsonSchema(), null, 2)}\n`, {
    headers: { "Content-Type": "application/json" },
  });
