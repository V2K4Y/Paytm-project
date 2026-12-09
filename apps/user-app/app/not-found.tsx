import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4">
      <p className="text-sm font-semibold text-brand-700">404</p>
      <h1 className="mt-2 text-3xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-ink-500">That link does not match a page in the wallet.</p>
      <Link href="/" className="mt-6 text-sm font-semibold text-brand-700">
        Go home
      </Link>
    </main>
  );
}
