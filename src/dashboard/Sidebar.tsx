"use client";

import Link from "next/link";
import { AppIcon } from "@/mascot/AppIcon";
import { Button, IconButton, PixelButton } from "@/ui/Button";
import { dayGroup, humanDate, type DayGroup } from "@/ui/dates";
import { Layout, Plus, Settings2, Snowflake } from "@/ui/icons";
import { usePreferences } from "@/ui/preferences";
import { SquareFill } from "@/ui/SquareFill";
import { useStudio } from "./store";

const GROUPS: DayGroup[] = ["Today", "Yesterday", "Earlier"];

interface SidebarProps {
  onHide: () => void;
  onSettings: () => void;
  /** Close the drawer after a choice on small screens. */
  onChoose: () => void;
}

export function Sidebar({ onHide, onSettings, onChoose }: SidebarProps) {
  const films = useStudio((s) => s.films);
  const state = useStudio((s) => s.filmsState);
  const current = useStudio((s) => s.film?.id);
  const working = useStudio((s) => Boolean(s.work));
  const snow = usePreferences((s) => s.snow);
  const setPreferences = usePreferences((s) => s.set);
  const { start } = useStudio.getState();

  return (
    <aside aria-label="Sidebar" className="on-ground flex h-full w-full flex-col border-r border-line bg-ground">
      <div className="flex items-center gap-1 pt-3 pr-2 pb-3 pl-4">
        <Link href="/" className="flex min-w-0 items-center gap-2 rounded-lg text-base leading-tight font-semibold tracking-[-0.025em]">
          <AppIcon size={30} working={working} />
          Chumps Frame
        </Link>
        <IconButton label="Hide sidebar" onClick={onHide} className="ml-auto">
          <Layout className="icon" aria-hidden />
        </IconButton>
      </div>
      <div className="px-3">
        <Link
          href="/films"
          onClick={onChoose}
          className="pixel-btn press flex min-h-11 items-center gap-2 px-4 font-medium [--edge:var(--ink)] [--rest:var(--surface)]"
        >
          <SquareFill />
          <Plus className="icon" aria-hidden />
          New film
        </Link>
      </div>

      <nav aria-label="Past films" className="scroll-thin mt-4 min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {state === "loading" && !films.length && <p className="px-3 text-base text-ink-2">Loading your films</p>}
        {state === "failed" && (
          <div className="mb-5 grid justify-items-start gap-2 px-3 text-base">
            <p>Your films did not load.</p>
            <Button variant="secondary" size="m" onClick={start}>
              Retry
            </Button>
          </div>
        )}
        {state === "ready" && !films.length && <p className="px-3 text-base text-ink-2">Films you make are listed here.</p>}
        {GROUPS.map((group) => {
          const list = films.filter((film) => dayGroup(film.updatedAt) === group);
          if (!list.length) return null;
          return (
            <section key={group} className="mb-4">
              <h2 className="px-3 pb-1 text-base font-medium tracking-normal text-ink-2">{group}</h2>
              <ul className="grid gap-0.5">
                {list.map((film) => (
                  <li key={film.id}>
                    <Link
                      href={`/films/${film.id}`}
                      onClick={onChoose}
                      aria-current={film.id === current ? "page" : undefined}
                      className={`pixel-btn block px-3 py-2 leading-snug ${film.id === current ? "[--rest:var(--surface)]" : ""}`}
                    >
                      <SquareFill />
                      <span className="block font-medium">{film.name}</span>
                      <span className="block text-[15px] text-ink-2">{humanDate(film.updatedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>

      <div className="flex items-center gap-1 border-t border-line p-3">
        <PixelButton
          onClick={onSettings}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left font-medium"
        >
          <Settings2 className="icon" aria-hidden />
          Settings
        </PixelButton>
        <PixelButton
          role="switch"
          aria-checked={snow}
          aria-label="Snow"
          title={snow ? "Turn the snow off" : "Turn the snow on"}
          data-tap="tick"
          onClick={() => setPreferences({ snow: !snow })}
          className="flex min-h-11 flex-none items-center gap-2 px-2"
        >
          <Snowflake className={`icon ${snow ? "" : "text-ink-2 opacity-60"}`} aria-hidden />
          <span aria-hidden className="pixel-switch" />
        </PixelButton>
      </div>
    </aside>
  );
}
