import Link from 'next/link';
import vi from '@/shared/i18n/vi.json';
import { PublicRegistrationForm } from '@/features/public/PublicRegistrationForm';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F8]">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <svg
              className="h-7 w-7 shrink-0 text-[#0F2942]"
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
            <span className="text-sm font-bold tracking-tight text-[#0F2942]">
              {vi.app.fullTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="#dang-ky-truc-tuyen"
              className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 md:inline-flex"
            >
              Đăng ký tập thử
            </a>
            <Link
              href="/dashboard"
              className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:inline-flex"
            >
              {vi.app.dashboardCta}
            </Link>
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-md bg-[#0F2942] px-4 text-sm font-medium text-white transition hover:bg-[#163A5C]"
            >
              {vi.app.loginCta}
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero & Quick Info */}
        <div className="grid w-full gap-6 lg:grid-cols-12">
          <section className="flex flex-col justify-center lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-red-700">
              {vi.app.phaseBadge}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {vi.app.fullTitle}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              Chiêu sinh liên tục các lớp Taekwondo cơ bản và nâng cao dành cho
              thiếu nhi, thiếu niên và người lớn. Phụ huynh và học viên có thể
              đăng ký tập thử trực tuyến bên dưới hoặc đăng nhập để theo dõi
              lịch tập, điểm danh và học phí hàng tháng.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#dang-ky-truc-tuyen"
                className="inline-flex h-10 items-center rounded-md bg-[#0F2942] px-5 text-sm font-medium text-white hover:bg-[#163A5C]"
              >
                Đăng ký tập thử ngay
              </a>
              <Link
                href="/login"
                className="inline-flex h-10 items-center rounded-md border border-[#0F2942] bg-white px-5 text-sm font-medium text-[#0F2942] hover:bg-[#EEF4F9]"
              >
                {vi.app.loginCta}
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex h-10 items-center rounded-md border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {vi.app.dashboardCta}
              </Link>
            </div>
          </section>

          <aside className="rounded-lg border border-slate-200 bg-white lg:col-span-5">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Thông tin ghi danh &amp; Liên hệ
              </h2>
            </div>
            <dl className="divide-y divide-slate-100 px-5 text-sm">
              <div className="py-3">
                <dt className="text-xs font-medium text-slate-500">
                  Khung giờ tập phổ biến (Thứ 2 – Thứ 7)
                </dt>
                <dd className="mt-1 tabular-nums text-slate-800">
                  Ca 1: 17:30 – 19:00 · Ca 2: 19:00 – 20:30
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs font-medium text-slate-500">
                  Nhóm lớp chiêu sinh
                </dt>
                <dd className="mt-1 text-slate-800">
                  Thiếu nhi (6–11 tuổi) · Thiếu niên (12–15 tuổi) · Thanh niên &amp;
                  Người lớn
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-xs font-medium text-slate-500">
                  Liên hệ Chủ CLB
                </dt>
                <dd className="mt-1 font-medium tabular-nums text-[#0F2942]">
                  Hotline: 0900 000 001 · Hỗ trợ tư vấn &amp; xếp lớp
                </dd>
              </div>
            </dl>
          </aside>
        </div>

        {/* Online Registration & Live Catalog */}
        <PublicRegistrationForm />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <span>
            © {new Date().getFullYear()} {vi.app.fullTitle}
          </span>
          <span>Cổng thông tin &amp; Quản lý nội bộ</span>
        </div>
      </footer>
    </div>
  );
}
