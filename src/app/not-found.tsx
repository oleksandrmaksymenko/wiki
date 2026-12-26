import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex-1 overflow-y-auto py-20 text-center">
      <p className="text-6xl font-bold text-zinc-300 dark:text-zinc-700">404</p>
      <h1 className="mt-4 text-2xl font-semibold">Сторінку не знайдено</h1>
      <Link href="/wiki" className="mt-6 inline-block text-blue-600 hover:underline">До статей</Link>
    </div>
  );
}
