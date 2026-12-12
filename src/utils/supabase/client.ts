/**
 * Local replacement for the Supabase browser client.
 * Talks to the app's own /api/auth endpoints. No external services.
 */
export type User = {
  id: string;
  email: string;
  email_confirmed_at?: string;
  app_metadata: { role?: string };
  user_metadata: { name?: string; role?: string };
};

export function createClient() {
  return {
    auth: {
      async getUser() {
        try {
          const res = await fetch('/api/auth/me', { credentials: 'same-origin' });
          if (!res.ok) return { data: { user: null }, error: { message: 'Not signed in' } };
          const { user } = await res.json();
          return { data: { user: user as User | null }, error: null };
        } catch {
          return { data: { user: null }, error: { message: 'Network error' } };
        }
      },
      async signOut() {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
        return { error: null };
      },
      onAuthStateChange(callback: (event: string, session: { user: User } | null) => void) {
        // Local sessions don't emit realtime events; report current state once.
        this.getUser().then(({ data }) => {
          callback(data.user ? 'SIGNED_IN' : 'SIGNED_OUT', data.user ? { user: data.user } : null);
        });
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  };
}
