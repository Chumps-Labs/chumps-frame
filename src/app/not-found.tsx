import type { Metadata } from "next";
import { Footer } from "@/landing/Footer";
import { LostNumber } from "@/landing/LostNumber";
import { LINKS } from "@/landing/links";
import { Nav } from "@/landing/Nav";
import { Button } from "@/ui/Button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="overflow-x-clip">
      <Nav />
      <main id="main" className="mx-auto w-full max-w-[1440px] px-4 pt-20 pb-20 text-center sm:px-8 lg:pt-28 lg:pb-28">
        <LostNumber />
        <h1 className="section-title mt-14 lg:mt-16">
          <span className="sr-only">404. </span>This page wandered off
        </h1>
        <p className="mx-auto mt-4 max-w-[36ch] text-[18px] text-ink-2">
          The address may be old or mistyped. We looked for it in all six styles.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button href="/">Go home</Button>
          <Button href="/films" variant="secondary">
            Start a film
          </Button>
        </div>
        <ul className="mt-8 flex flex-wrap justify-center gap-x-7 gap-y-3">
          {LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="rounded border-b border-ink-2/50 pb-0.5 font-medium hover:border-ink">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
