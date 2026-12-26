// Runs on every page as it is built (the site is static): see src/lib/french-spacing.ts.
import { defineMiddleware } from 'astro:middleware';
import { spaceHtml } from './lib/french-spacing';

export const onRequest = defineMiddleware(async (_, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const { status, statusText, headers } = response;
  return new Response(spaceHtml(await response.text()), { status, statusText, headers });
});
