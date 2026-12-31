"use client";

import { useEffect } from "react";
import { faceArt } from "@/mascot/posters";
import { Button } from "@/ui/Button";
import { Sticker } from "@/ui/Sticker";

export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="grid min-h-dvh content-center px-4 sm:px-8 lg:px-12">
      <div className="mx-auto w-full max-w-[720px]">
        <Sticker first src={faceArt("fur", true)} width={176} tilt={-6} />
        <h1 className="section-title mt-6">This page stopped working</h1>
        <p className="mt-4 max-w-[44ch] text-ink-2">Your saved films are not affected. Try again, or go back to the start.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button onClick={reset}>Try again</Button>
          <Button href="/" variant="secondary">
            Go to the start
          </Button>
        </div>
      </div>
    </main>
  );
}
