"use client";

import Link from "next/link";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { LetterRoll } from "@/ui/LetterRoll";
import { StartButton } from "./choice";
import { LINKS } from "./links";
import { NightScene } from "./NightScene";
import { PixelWordmark } from "./PixelWordmark";

/** The last call to action. Its sticker rests on the edge of the footer below. */
export function Closing() {
  return (
      <section className="mx-auto flex w-full max-w-[1440px] flex-wrap items-end justify-between gap-x-10 gap-y-8 px-4 pt-28 sm:px-8 lg:px-12 lg:pt-44">
        <div className="pb-12 lg:pb-20">
          <h2 className="section-title">Start with one sentence</h2>
          <div className="mt-8">
            <StartButton />
          </div>
        </div>
        <WatchingSticker width={176} peel keep="fur" sleeps className="-mb-4 lg:mr-16" />
      </section>
  );
}

/** Day turns to a winter night, square by square. The words are in the sky, the camp is below them. */
export function Footer() {
  return (
    <footer className="later night relative isolate overflow-hidden text-white">
      <NightScene />
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-[300px] pb-[400px] sm:px-8 lg:px-12 lg:pt-[330px] lg:pb-[440px]">
        <PixelWordmark />
        <div className="mt-8 flex flex-wrap items-start justify-between gap-x-12 gap-y-6">
          <ul className="flex flex-wrap gap-x-8 gap-y-3">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="rounded font-medium">
                  <LetterRoll>{link.label}</LetterRoll>
                </a>
              </li>
            ))}
            <li>
              <Link href="/films" prefetch={false} className="rounded font-medium">
                <LetterRoll>Your films</LetterRoll>
              </Link>
            </li>
          </ul>
          <p>Coming soon to Chumps Lab.</p>
        </div>
      </div>
    </footer>
  );
}
