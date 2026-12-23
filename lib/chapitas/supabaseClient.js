import { createClient } from '@supabase/supabase-js';

import { vigilarRecuperacion } from './recoverySession';

export * from './chapitaId';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase no configurado. Definí NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY'
  );
}

// Se lee antes de createClient: detectSessionInUrl limpia el ?code= de la URL.
const llegoConCodigo =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('code');

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});

if (typeof window !== 'undefined') {
  vigilarRecuperacion(supabase, { llegoConCodigo });
}
