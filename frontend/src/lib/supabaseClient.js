import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const forceDevAuth = globalThis?.localStorage?.getItem('vericore_force_dev_auth') === 'true';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Supabase env vars VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY are not set');
}

let supabase;

if (supabaseUrl && supabaseAnonKey && !forceDevAuth) {
  supabase = createClient(supabaseUrl, supabaseAnonKey);
} else {
  const devSessionKey = 'vericore_dev_session';

  const readDevSession = () => {
    try {
      const raw = localStorage.getItem(devSessionKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const writeDevSession = (session) => {
    localStorage.setItem(devSessionKey, JSON.stringify(session));
  };

  const DEV_USER_ID = '11111111-1111-1111-1111-111111111111';
  const createDevSession = (email) => ({
    access_token: 'dev-access-token',
    user: {
      id: DEV_USER_ID,
      email,
    },
  });

  // Minimal stub to avoid runtime crashes during development when env vars are not provided.
  supabase = {
    auth: {
      async signInWithPassword() {
        const session = createDevSession('dev@vericore.local');
        writeDevSession(session);
        return { data: { session }, error: null };
      },
      async signUp() {
        const session = createDevSession('dev@vericore.local');
        writeDevSession(session);
        return { data: { session }, error: null };
      },
      async getSession() {
        const session = readDevSession();
        return { data: { session }, error: null };
      },
      onAuthStateChange(callback) {
        callback('INITIAL_SESSION', readDevSession());
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  };
}

export { supabase };
export default supabase;
