"use client";

import { useEffect, useState } from "react";
import { WatchingSticker } from "@/mascot/WatchingSticker";
import { Button } from "@/ui/Button";
import { Card } from "@/ui/Card";
import { Check, Copy } from "@/ui/icons";
import { Tabs } from "@/ui/Tabs";

const DOORS = {
  CLI: {
    says: "Check, render and make a contact sheet from the terminal.",
    code: "pnpm mgs check examples/tallyport\npnpm mgs render examples/tallyport\npnpm mgs sheet examples/tallyport -o sheet.jpg",
  },
  MCP: {
    says: "Give your agent the same tools. Point it at this command.",
    code: "node <this folder>/apps/cli/src/main.ts mcp",
  },
  HTTP: {
    says: "Start the server, then send each command a JSON body.",
    code: "pnpm mgs serve\nPOST http://127.0.0.1:5110/v1/<command>",
  },
} as const;
type Door = keyof typeof DOORS;
const TABS = Object.keys(DOORS) as Door[];

export function Developers() {
  const [door, setDoor] = useState<Door>("CLI");
  const [copied, setCopied] = useState<"" | "yes" | "no">("");

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(DOORS[door].code);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <section id="developers" className="relative mx-auto w-full max-w-[1440px] px-4 pt-24 sm:px-8 lg:-scroll-mt-20 lg:px-12 lg:pt-36">
      {/* In the gap above the heading: on the right on phones, left of the middle on large screens. */}
      <div className="absolute right-4 md:right-[58%]" style={{ top: -8 }}>
        <WatchingSticker look="pour" width={124} tilt={10} peel keep="pour" />
      </div>
      <h2 className="section-title">Built for agents too</h2>
      <div className="relative mt-8 max-w-[960px] lg:mt-12">
        <div className="absolute -top-36 right-4 hidden md:block xl:top-8 xl:-right-48">
          <WatchingSticker look="machine" width={150} tilt={-6} peel keep="machine" />
        </div>
        <div className="absolute left-[9%] hidden md:block" style={{ top: "calc(100% + 14px)" }}>
          <WatchingSticker look="sew" width={132} tilt={-8} peel keep="sew" />
        </div>
        <Card className="later">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3">
            <Tabs id="door" label="Ways in" tabs={TABS} value={door} onChange={setDoor} />
            <Button variant="secondary" size="m" onClick={copy}>
              {copied === "yes" ? <Check className="icon" aria-hidden /> : <Copy className="icon" aria-hidden />}
              <span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Select and copy" : "Copy"}</span>
            </Button>
          </div>
          <div role="tabpanel" id="door-panel" aria-labelledby={`door-tab-${door}`} className="border-t border-line p-4 sm:p-6">
            <p>{DOORS[door].says}</p>
            <pre className="mt-4 min-h-[7.5em] font-mono text-[15px] leading-[1.8] whitespace-pre-wrap [overflow-wrap:anywhere]">
              {DOORS[door].code}
            </pre>
          </div>
        </Card>
      </div>
    </section>
  );
}
