'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import vi from '@/shared/i18n/vi.json';
import { formatApiError } from '@/shared/api/client';
import { login } from '@/features/auth/api';

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      await login(identifier, password);
      router.push('/dashboard');
    } catch (err) {
      setErrorMessage(formatApiError(err, 'Đăng nhập thất bại. Vui lòng thử lại.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-4 py-12">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 sm:p-7">
        <div className="mb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#0F2942] hover:underline"
          >
            <svg
              className="h-6 w-6 shrink-0 text-[#0F2942]"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
            >
              <rect width="32" height="32" rx="6" fill="currentColor" />
              <path d="M7 14h18v3.5H7V14z" fill="#FFFFFF" />
              <path
                d="M13 17.5l-3.5 7.5h3.2l2.3-5.2 2.3 5.2h3.2L17 17.5h-4z"
                fill="#DC2626"
              />
              <path d="M12.5 11.5h7V14h-7v-2.5z" fill="#FFFFFF" />
            </svg>
            <span>{vi.app.fullTitle}</span>
          </Link>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            {vi.auth.loginTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-500">{vi.auth.loginSubtitle}</p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="identifier"
              className="block text-xs font-medium text-slate-700"
            >
              {vi.auth.identifierLabel}
            </label>
            <input
              id="identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={vi.auth.identifierPlaceholder}
              className="mt-1 block h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none focus:ring-1 focus:ring-[#0F2942]"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-slate-700"
            >
              {vi.auth.passwordLabel}
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={vi.auth.passwordPlaceholder}
              className="mt-1 block h-10 w-full rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none focus:ring-1 focus:ring-[#0F2942]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-10 w-full rounded-md bg-[#0F2942] px-4 text-sm font-medium text-white transition hover:bg-[#163A5C] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? vi.auth.submitting : vi.auth.submit}
          </button>
        </form>
      </div>
    </main>
  );
}
