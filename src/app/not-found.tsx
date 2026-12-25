import type { Metadata } from "next";
import { STICKER } from "@/mascot/posters";
import { Button } from "@/ui/Button";
import { Sticker } from "@/ui/Sticker";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-dvh content-center px-4 sm:px-8 lg:px-12">
      <div className="mx-auto w-full max-w-[720px]">
        <Sticker src={STICKER.draw} width={176} tilt={-6} />
        <h1 className="section-title mt-6">This page is not here</h1>
        <p className="mt-4 max-w-[44ch] text-ink-2">The link may be old, or the address may have a typo in it.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button href="/">Go to the start</Button>
          <Button href="/films" variant="secondary">
            Your films
          </Button>
        </div>
      </div>
    </main>
  );
}
