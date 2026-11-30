'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function ResetPassword() {
  const [token, setToken] = useState(null);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (value) {
      setToken(value);
      window.history.replaceState(null, '', window.location.pathname);
    }
    setReady(true);
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('The passwords must match.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (response.ok) {
        setComplete(true);
        setPassword('');
        setConfirmation('');
        setToken(null);
      } else {
        setError(data.error);
      }
    } catch {
      setError('Password recovery is temporarily unavailable. Try again shortly.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 p-4 text-slate-900">
      <section className="w-full max-w-md space-y-5 rounded-lg bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">Reset your password</h1>
        {complete ? (
          <p role="status">Your password was changed. Sign in with your new password.</p>
        ) : ready && !token ? (
          <p role="status">Open the link from your email or request a new one from the sign-in page.</p>
        ) : token ? (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-slate-600">Use between 15 and 128 characters.</p>
            <label className="block text-sm font-medium">
              New password
              <input required type="password" autoComplete="new-password" value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 p-2" />
            </label>
            <label className="block text-sm font-medium">
              Confirm new password
              <input required type="password" autoComplete="new-password" value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 p-2" />
            </label>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <button type="submit" disabled={saving}
              className="w-full rounded-md bg-teal-700 p-2 font-medium text-white disabled:opacity-50">
              {saving ? 'Changing password…' : 'Change password'}
            </button>
          </form>
        ) : null}
        <Link href="/login" className="inline-block text-sm font-medium text-teal-700">Back to sign in</Link>
      </section>
    </main>
  );
}
