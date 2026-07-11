// ============================================================
//  AUTORIG – Supabase Auth Client (shared across pages)
// ============================================================
const SUPABASE_URL  = 'https://rqtssmcaycugsvyodkiu.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJxdHNzbWNheWN1Z3N2eW9ka2l1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0NTU5NzAsImV4cCI6MjA5MzAzMTk3MH0.i7tKxSFwNjdESmurIR6LKTn--3uGmVJEnU2qzVxzP2k';

// Initialise client (requires @supabase/supabase-js UMD loaded first)
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);

/**
 * After a successful Supabase auth event, tell the Node backend about it so
 * that the express-session cookie is set and all existing protected routes
 * keep working unchanged.
 */
async function syncSessionWithBackend(session) {
  if (!session?.access_token) return false;
  try {
    const res = await fetch('/api/auth/supabase-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ access_token: session.access_token })
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Kick off a provider OAuth flow.
 * After success Supabase redirects to /auth-callback.html which finishes the job.
 */
async function signInWithProvider(provider) {
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth-callback.html`
    }
  });
  if (error) {
    console.error(`${provider} OAuth error:`, error.message);
    showAuthError(`${provider} login failed: ${error.message}`);
  }
}

/** Tiny helper – show a styled error banner if the page has #authError */
function showAuthError(msg) {
  const el = document.getElementById('authError');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
  else     { alert(msg); }
}

function showAuthSuccess(msg) {
  const el = document.getElementById('authSuccess');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}
