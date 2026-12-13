// Runs once when the server starts. Cleans up on start and every 2 minutes while it is awake.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { cleanup } = await import('./lib/cleanup');
  const run = () => cleanup().catch((e) => console.error(e));
  void run();
  setInterval(run, 120_000);
}
