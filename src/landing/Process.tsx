"use client";

import dynamic from "next/dynamic";
import { useRef } from "react";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { useNear } from "@/ui/useNear";

/** The same size as the demo, so nothing jumps when it takes over. */
function Waiting() {
  return (
    <>
      <div className="flex min-h-11 items-end">
        <h2 className="section-title">Watch a film get made</h2>
      </div>
      <div className="mt-8 h-[920px] rounded-xl border border-line lg:mt-12 lg:h-[690px]" />
    </>
  );
}

// It is made of real dashboard parts, so its code only comes when someone scrolls towards it.
const ProcessDemo = dynamic(() => import("./ProcessDemo").then((m) => m.ProcessDemo), { ssr: false, loading: Waiting });

export function Process() {
  const root = useRef<HTMLElement>(null);
  const near = useNear(root, "900px");
  return (
    <section ref={root} id="process" className="relative mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      <div className="absolute top-14 hidden lg:block" style={{ left: "56%" }}>
        <WatchingSticker look="build" width={150} tilt={-7} peel keep="build" />
      </div>
      {near ? <ProcessDemo /> : <Waiting />}
    </section>
  );
}
