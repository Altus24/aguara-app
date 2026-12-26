'use client';

import { useState } from 'react';
import Link from 'next/link';
import HelpHint from '@/components/shared/HelpHint';
import { pedirResetPassword } from '@/lib/chapitas/authAguara';

function AdminRecuperarPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      await pedirResetPassword(email.trim().toLowerCase(), 'admin');
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-md px-4 py-12">
      <div className="mb-8 flex items-center justify-center gap-1.5">
        <h1 className="text-xl font-semibold text-blue-800 text-center">
          Recuperar contraseña de superadmin
        </h1>
        <HelpHint text="Te enviamos un enlace al email de la cuenta. Abrilo en este mismo navegador." />
      </div>

      {sent ? (
        <p className="rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Si ese email tiene cuenta, vas a recibir el enlace en unos minutos. Revisá también spam.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 rounded-lg bg-white p-6 shadow-md">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2"
            />
          </div>
          {error && (
            <p className="text-red-600 text-sm" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? 'Enviando...' : 'Enviar enlace'}
          </button>
        </form>
      )}

      <p className="mt-6 text-center">
        <Link href="/admin/login" className="text-blue-600 underline">
          Volver al ingreso
        </Link>
      </p>
    </section>
  );
}

export default AdminRecuperarPassword;
