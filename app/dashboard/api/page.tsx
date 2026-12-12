// Developer dashboard shell. Supabase Auth, key management and the whsec_ reveal arrive with the Supabase setup.
export default function DashboardApi() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  return (
    <div className="grid">
      <div>
        <h1>API Keys</h1>
        <p className="muted">Create and revoke bwb_live_ keys, track minutes, set a monthly spend cap, reveal your whsec_ webhook secret.</p>
      </div>

      {configured ? (
        <div className="panel">
          <h2>Sign in</h2>
          <p className="muted">Supabase is configured. Sign-in and key management are the next build step.</p>
        </div>
      ) : (
        <div className="panel">
          <h2>Supabase is not configured</h2>
          <p className="muted">
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Netlify
            environment variables, then redeploy. Until then the API runs in memory using <code>BWB_DEV_API_KEY</code>.
          </p>
        </div>
      )}
    </div>
  );
}
