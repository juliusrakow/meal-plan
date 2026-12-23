// Fetches a recipe page for a signed-in member (browsers cannot read other sites directly).
// Returns only the page's JSON-LD blocks and title; parsing happens in the app.
import { createClient } from 'npm:@supabase/supabase-js@2';

const MAX_BYTES = 3_000_000;
const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Public web pages only: no raw IP addresses, local names, credentials or odd ports.
function allowed(url: URL): boolean {
  return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.port &&
    url.hostname.includes('.') && !/^[\d.]+$|:|\[/.test(url.hostname) &&
    !/\.(local|internal|localhost)$/i.test(url.hostname);
}

async function fetchPage(start: URL): Promise<string> {
  let url = start;
  const signal = AbortSignal.timeout(10_000);
  for (let hop = 0; hop < 5; hop++) {
    if (!allowed(url)) throw new Error('That address is not allowed');
    const res = await fetch(url, { redirect: 'manual', signal, headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (compatible; RecipeImport/1.0)' } });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = new URL(next, url); continue; }
    if (!res.ok || !res.body) throw new Error(`The site answered with ${res.status}`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('The page is too large');
      chunks.push(chunk);
    }
    const bytes = new Uint8Array(size);
    chunks.reduce((at, c) => (bytes.set(c, at), at + c.length), 0);
    const charset = /charset=([\w-]+)/i.exec(res.headers.get('content-type') ?? '')?.[1] ?? 'utf-8';
    try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
  }
  throw new Error('Too many redirects');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });

  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: member } = await client.rpc('is_member');
  if (member !== true) return reply(403, { error: 'Sign in first' });

  try {
    const { url } = await req.json();
    const html = await fetchPage(new URL(String(url)));
    const blocks = [...html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
    return reply(200, { blocks: blocks.slice(0, 20), title });
  } catch (e) {
    return reply(400, { error: e instanceof Error ? e.message : 'Could not read that page' });
  }
});
