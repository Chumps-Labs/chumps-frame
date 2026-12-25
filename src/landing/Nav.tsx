"use client";

import { AppIcon } from "@/mascot/AppIcon";
import { ArrowUpRight, Menu } from "@/ui/icons";
import { LetterRoll } from "@/ui/LetterRoll";
import { Popover } from "@/ui/Popover";
import { useLoadPreferences } from "@/ui/preferences";
import { StartButton } from "./choice";

export const LINKS = [
  { href: "#work", label: "Work" },
  { href: "#directions", label: "Directions" },
  { href: "#process", label: "Process" },
  { href: "#developers", label: "Developers" },
];

export function Nav() {
  useLoadPreferences();
  return (
    <header className="on-ground relative z-20 mx-auto flex w-full max-w-[1440px] items-center gap-2 px-4 pt-4 pb-3 sm:gap-3 sm:px-8 lg:px-12">
      {/* A plain anchor: this is the page it links to. */}
      <a href="#top" className="flex min-w-0 items-center gap-2 rounded-lg text-[15px] leading-tight font-semibold tracking-[-0.025em] sm:gap-3 sm:text-[18px]">
        <span className="nav-mark flex-none">
          <AppIcon size={42} />
        </span>
        Chumps Motion Lab
      </a>
      <nav aria-label="Main" className="ml-auto hidden items-center gap-8 pr-4 lg:flex">
        {LINKS.map((link) => (
          <a key={link.href} href={link.href} className="rounded font-medium">
            <LetterRoll>{link.label}</LetterRoll>
          </a>
        ))}
      </nav>
      <div className="-mr-2 ml-auto flex items-center gap-1 max-sm:[&_.btn]:px-3 lg:mr-0 lg:ml-0">
        <StartButton variant="ink" size="m">
          Start a film
          <ArrowUpRight className="-mr-1 hidden size-5 sm:block" aria-hidden />
        </StartButton>
        <div className="lg:hidden">
          <Popover
            label="Menu"
            panelClassName="top-[calc(100%+8px)] right-0 w-56 p-2"
            triggerClassName="icon-btn press"
            trigger={<Menu className="icon" aria-hidden />}
          >
            {(close) =>
              LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={close}
                  className="flex min-h-11 items-center rounded-lg px-3 font-medium hover:bg-ground"
                >
                  {link.label}
                </a>
              ))
            }
          </Popover>
        </div>
      </div>
    </header>
  );
}
