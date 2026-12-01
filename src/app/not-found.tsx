import Link from "next/link";
import { brandLabel } from "@/lib/brand";
import { getLocale } from "@/lib/i18n/locale";
import { getPlatformBrand } from "@/server/brand";

export default async function NotFound() {
  const locale = await getLocale();
  const name = brandLabel(await getPlatformBrand(), locale);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <h1 className="text-2xl font-semibold">404</h1>
      <Link className="mt-4 text-sm underline" href="/">
        {name}
      </Link>
    </main>
  );
}
