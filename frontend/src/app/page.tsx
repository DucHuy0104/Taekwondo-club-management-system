import Link from 'next/link';
import vi from '@/shared/i18n/vi.json';
import { API_BASE_URL } from '@/shared/api/client';

export default function HomePage() {
  const spaces = [
    vi.spaces.backoffice,
    vi.spaces.instructor,
    vi.spaces.parent,
  ];

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8 space-y-3">
        <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
          {vi.app.phaseBadge}
        </span>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {vi.app.title}
        </h1>
        <p className="max-w-2xl text-base text-slate-600">{vi.app.subtitle}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            {vi.app.loginCta}
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {vi.app.dashboardCta}
          </Link>
        </div>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {spaces.map((space) => (
          <article
            key={space.title}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              {space.title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              {space.description}
            </p>
          </article>
        ))}
      </section>

      <footer className="mt-10 rounded-xl border border-slate-200 bg-slate-100/70 p-4 text-sm text-slate-600">
        <p>
          <span className="font-medium text-slate-800">
            {vi.status.apiEndpointLabel}:
          </span>{' '}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs text-slate-800">
            {API_BASE_URL}
          </code>
        </p>
        <p className="mt-1 text-xs text-slate-500">{vi.status.docsHint}</p>
      </footer>
    </main>
  );
}
