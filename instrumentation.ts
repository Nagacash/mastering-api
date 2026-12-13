// Runs once when the server starts. Cleans up on start and every 2 minutes while it is awake.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // TEMPORARY sign-in diagnostic. Logs the key's type and public instance id, never the key.
  const key = process.env.CLERK_SECRET_KEY ?? '';
  const names = Object.keys(process.env).filter((n) => /clerk/i.test(n)).map((n) => JSON.stringify(n));
  void fetch('https://api.clerk.com/v1/jwks', { headers: { Authorization: `Bearer ${key.trim()}` } })
    .then(async (r) => {
      const body = (await r.json()) as { keys?: { kid: string }[] };
      const type = /^sk_(live|test)_/.exec(key)?.[0] ?? 'not-a-secret-key';
      console.log(`clerk-check type=${type} length=${key.length} padded=${/[\s"']/.test(key)} status=${r.status} instance=${body.keys?.map((k) => k.kid).join(',') ?? 'none'} vars=${names.join(',')}`);
    })
    .catch(() => console.log('clerk-check failed to reach Clerk'));
  const { cleanup } = await import('./lib/cleanup');
  const run = () => cleanup().catch((e) => console.error(e));
  void run();
  setInterval(run, 120_000);
}
