"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { FilmInWork } from "@/api/studioTypes";
import type { Film, Project } from "@/api/types";
import { AppIcon } from "@/mascot/AppIcon";
import { Button, IconButton, PixelButton } from "@/ui/Button";
import { dayGroup, humanDate, type DayGroup } from "@/ui/dates";
import { Dialog } from "@/ui/Dialog";
import { Archive, Bookmark, ChevronDown, ChevronRight, Close, Copy, Folder, FolderPlus, Layout, MoreHorizontal, Pencil, Plus, Search, Settings2, Snowflake, Trash, Undo } from "@/ui/icons";
import { Menu, type MenuItem, type MenuSpot } from "@/ui/Menu";
import { usePreferences } from "@/ui/preferences";
import { SquareFill } from "@/ui/SquareFill";
import { ProjectDialog } from "./ProjectDialog";
import { useStudio } from "./store";

const GROUPS: DayGroup[] = ["Today", "Yesterday", "Earlier"];
const ICON = <span className="icon" />;

interface SidebarProps {
  onHide: () => void;
  onSettings: () => void;
  /** Close the drawer after a choice on small screens. */
  onChoose: () => void;
}

/** Under a film's name: when it was last changed, or how far it is while it is being made. */
function Line({ film, at, inWork, within }: { film: string; at: string; inWork: FilmInWork[]; within?: string }) {
  const now = inWork.find((w) => w.filmId === film);
  if (!now) return <span className="block truncate text-[15px] text-ink-2">{within ? `${within} · ${humanDate(at)}` : humanDate(at)}</span>;
  const said = now.waits ? "Waiting its turn" : now.state === "running" ? `Being made, ${now.percent}%` : now.state === "done" ? "Ready to look at" : "Stopped, open it to see why";
  return <span className={`block text-[15px] font-medium tabular-nums ${now.state === "failed" ? "text-bad" : now.state === "done" ? "text-ok" : "text-blue"}`}>{said}</span>;
}

/** A name being changed where it stands. Enter keeps it, Esc does not. */
function Rename({ name, label, onDone }: { name: string; label: string; onDone: (next: string | null) => void }) {
  const [value, setValue] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => input.current?.select(), []);
  const end = (next: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(next?.trim() && next.trim() !== name ? next.trim().slice(0, 160) : null);
  };
  return (
    <input
      ref={input}
      autoFocus
      aria-label={label}
      value={value}
      maxLength={160}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => end(value)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter") end(value);
        if (event.key === "Escape") end(null);
      }}
      className="my-1 min-h-10 w-full rounded-lg border border-blue bg-surface px-3 font-medium"
    />
  );
}

/** One line of the list with a button for its menu, which a right click opens as well. */
function Row({ menu, label, children }: { menu: () => MenuItem[]; label: string; children: ReactNode }) {
  const [spot, setSpot] = useState<MenuSpot | null>(null);
  const close = useCallback(() => setSpot(null), []);
  return (
    <div
      className="group/row relative"
      onContextMenu={(event) => {
        event.preventDefault();
        setSpot({ x: event.clientX, y: event.clientY });
      }}
    >
      {children}
      <span className={`absolute top-1 right-1 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 ${spot ? "" : "opacity-0 max-lg:opacity-100"}`}>
        <IconButton
          label={`More for ${label}`}
          aria-haspopup="menu"
          aria-expanded={Boolean(spot)}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setSpot({ x: box.left, y: box.bottom + 4 });
          }}
        >
          <MoreHorizontal className="icon" aria-hidden />
        </IconButton>
      </span>
      {spot && <Menu at={spot} label={label} items={menu()} onClose={close} />}
    </div>
  );
}

export function Sidebar({ onHide, onSettings, onChoose }: SidebarProps) {
  const router = useRouter();
  const films = useStudio((s) => s.films);
  const projects = useStudio((s) => s.projects);
  const state = useStudio((s) => s.filmsState);
  const inWork = useStudio((s) => s.inWork);
  const current = useStudio((s) => s.film?.id);
  const working = useStudio((s) => Boolean(s.work));
  const snow = usePreferences((s) => s.snow);
  const setPreferences = usePreferences((s) => s.set);
  const { start, tidy, duplicate, remove, addProject, changeProject, removeProject, setDraft } = useStudio.getState();

  const [find, setFind] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [putAway, setPutAway] = useState(false);
  const [asking, setAsking] = useState<{ kind: "film" | "project"; id: string; name: string } | null>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      search.current?.focus();
      search.current?.select();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  const live = projects.filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name));
  const inProject = (film: Film) => live.find((p) => p.id === film.project);
  const shown = films.filter((f) => !f.archived);
  const away = films.filter((f) => f.archived);
  const awayProjects = projects.filter((p) => p.archived);
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? films.filter((f) => words.every((w) => `${f.name} ${projects.find((p) => p.id === f.project)?.name ?? ""}`.toLowerCase().includes(w))) : null;

  /** A new film, in a project or on its own. */
  const begin = (project?: string) => {
    setDraft({ project });
    router.push("/films");
    onChoose();
  };

  const filmMenu = (film: Film): MenuItem[] => [
    { label: "Rename", icon: <Pencil className="icon" aria-hidden />, onSelect: () => setRenaming(film.id) },
    ...(film.archived ? [] : [{ label: film.pinned ? "Unpin" : "Pin to the top", icon: <Bookmark className="icon" aria-hidden />, onSelect: () => tidy(film.id, { pinned: !film.pinned }) }]),
    {
      label: "Move to project",
      icon: <Folder className="icon" aria-hidden />,
      more: [
        { label: "New project", icon: <FolderPlus className="icon" aria-hidden />, onSelect: () => setOpened(addProject(film.name, film.id).id) },
        ...live.map((p) => ({ label: p.name, checked: film.project === p.id, icon: ICON, onSelect: () => tidy(film.id, { project: p.id }) })),
        { label: "No project", checked: !inProject(film), icon: ICON, onSelect: () => tidy(film.id, { project: null }) },
      ],
    },
    {
      label: "Duplicate",
      icon: <Copy className="icon" aria-hidden />,
      onSelect: () => void duplicate(film.id).then((id) => id && router.push(`/films/${id}`)),
    },
    film.archived
      ? { label: "Bring back", icon: <Undo className="icon" aria-hidden />, onSelect: () => tidy(film.id, { archived: false }) }
      : {
          label: "Archive",
          icon: <Archive className="icon" aria-hidden />,
          onSelect: () => {
            tidy(film.id, { archived: true, pinned: false });
            if (film.id === current) router.push("/films");
          },
        },
    { label: "Delete", danger: true, icon: <Trash className="icon" aria-hidden />, onSelect: () => setAsking({ kind: "film", id: film.id, name: film.name }) },
  ];

  const projectMenu = (project: Project): MenuItem[] => [
    ...(project.archived ? [] : [{ label: "New film in it", icon: <Plus className="icon" aria-hidden />, onSelect: () => begin(project.id) }]),
    { label: "Notes and pictures", icon: <Settings2 className="icon" aria-hidden />, onSelect: () => setOpened(project.id) },
    { label: "Rename", icon: <Pencil className="icon" aria-hidden />, onSelect: () => setRenaming(project.id) },
    project.archived
      ? { label: "Bring back", icon: <Undo className="icon" aria-hidden />, onSelect: () => changeProject(project.id, { archived: false }) }
      : { label: "Archive", icon: <Archive className="icon" aria-hidden />, onSelect: () => changeProject(project.id, { archived: true }) },
    { label: "Delete", danger: true, icon: <Trash className="icon" aria-hidden />, onSelect: () => setAsking({ kind: "project", id: project.id, name: project.name }) },
  ];

  const filmRow = (film: Film, within?: string) => (
    <li key={film.id}>
      {renaming === film.id ? (
        <Rename
          name={film.name}
          label="Name of the film"
          onDone={(name) => {
            setRenaming(null);
            if (name) tidy(film.id, { name });
          }}
        />
      ) : (
        <Row label={film.name} menu={() => filmMenu(film)}>
          <Link
            href={`/films/${film.id}`}
            onClick={onChoose}
            onKeyDown={(event) => {
              if (event.key === "F2") setRenaming(film.id);
            }}
            aria-current={film.id === current ? "page" : undefined}
            className={`pixel-btn block py-2 pr-11 pl-3 leading-snug ${film.id === current ? "[--rest:var(--surface)]" : ""}`}
          >
            <SquareFill />
            <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{film.name}</span>
            <Line film={film.id} at={film.updatedAt} inWork={inWork} within={within} />
          </Link>
        </Row>
      )}
    </li>
  );

  const heading = (text: string, action?: ReactNode) => (
    <div className="flex min-h-9 items-center justify-between pr-1 pl-3">
      <h2 className="text-base font-medium tracking-normal text-ink-2">{text}</h2>
      {action}
    </div>
  );

  const pinned = shown.filter((f) => f.pinned);
  const loose = shown.filter((f) => !f.pinned && !inProject(f));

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
      <div className="grid gap-2 px-3">
        <PixelButton onClick={() => begin()} className="flex min-h-11 items-center gap-2 px-4 text-left font-medium [--edge:var(--ink)] [--rest:var(--surface)]">
          <Plus className="icon" aria-hidden />
          New film
        </PixelButton>
        <div className="relative">
          <Search className="icon pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-2" aria-hidden />
          <input
            ref={search}
            type="text"
            aria-label="Search films"
            placeholder="Search films"
            title="Ctrl K"
            value={find}
            onChange={(event) => setFind(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              event.stopPropagation();
              setFind("");
              event.currentTarget.blur();
            }}
            className="min-h-10 w-full rounded-lg border border-line bg-surface pr-9 pl-10 text-[15px] placeholder:text-ink-2"
          />
          {find && (
            <span className="absolute top-0 right-0">
              <IconButton label="Clear search" onClick={() => setFind("")}>
                <Close className="icon" aria-hidden />
              </IconButton>
            </span>
          )}
        </div>
      </div>

      <nav aria-label="Films and projects" className="scroll-thin mt-3 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pb-4">
        {state === "loading" && !films.length && <p className="px-3 text-base text-ink-2">Loading your films</p>}
        {state === "failed" && (
          <div className="mb-5 grid justify-items-start gap-2 px-3 text-base">
            <p>Your films did not load.</p>
            <Button variant="secondary" size="m" onClick={start}>
              Retry
            </Button>
          </div>
        )}

        {found ? (
          <section>
            {heading(found.length ? `${found.length} found` : "Nothing found")}
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{found.slice(0, 60).map((film) => filmRow(film, film.archived ? "Archived" : inProject(film)?.name))}</ul>
          </section>
        ) : (
          <>
            {pinned.length > 0 && (
              <section className="mb-3">
                {heading("Pinned")}
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{pinned.map((film) => filmRow(film, inProject(film)?.name))}</ul>
              </section>
            )}

            <section className="mb-3">
              {heading(
                "Projects",
                <IconButton label="New project" onClick={() => setOpened(addProject("New project").id)}>
                  <FolderPlus className="icon" aria-hidden />
                </IconButton>,
              )}
              {!live.length && <p className="px-3 pb-1 text-[15px] text-ink-2">Keep the films of one brand together, with its notes and pictures.</p>}
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                {live.map((project) => {
                  const own = shown.filter((f) => f.project === project.id);
                  const open = !closed[project.id];
                  return (
                    <li key={project.id}>
                      {renaming === project.id ? (
                        <Rename
                          name={project.name}
                          label="Name of the project"
                          onDone={(name) => {
                            setRenaming(null);
                            if (name) changeProject(project.id, { name: name.slice(0, 80) });
                          }}
                        />
                      ) : (
                        <Row label={project.name} menu={() => projectMenu(project)}>
                          <PixelButton
                            aria-expanded={open}
                            onClick={() => setClosed((c) => ({ ...c, [project.id]: open }))}
                            onKeyDown={(event) => {
                              if (event.key === "F2") setRenaming(project.id);
                            }}
                            className="flex min-h-10 w-full items-center gap-2 pr-11 pl-2 text-left font-medium"
                          >
                            {open ? <ChevronDown className="icon text-ink-2" aria-hidden /> : <ChevronRight className="icon text-ink-2" aria-hidden />}
                            <span className="min-w-0 flex-1 truncate">{project.name}</span>
                            <span className="text-[15px] font-normal text-ink-2 tabular-nums group-hover/row:opacity-0">{own.length || ""}</span>
                          </PixelButton>
                        </Row>
                      )}
                      {open && (
                        <ul className="mb-1 ml-4 grid grid-cols-[minmax(0,1fr)] gap-0.5 border-l border-line pl-1">
                          {own.map((film) => filmRow(film))}
                          <li>
                            <PixelButton onClick={() => begin(project.id)} className="flex min-h-9 w-full items-center gap-2 px-3 text-left text-[15px] text-ink-2">
                              <Plus className="icon" aria-hidden />
                              New film here
                            </PixelButton>
                          </li>
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {state === "ready" && !films.length && <p className="px-3 text-base text-ink-2">Films you make are listed here.</p>}
            {GROUPS.map((group) => {
              const list = loose.filter((film) => dayGroup(film.updatedAt) === group);
              if (!list.length) return null;
              return (
                <section key={group} className="mb-3">
                  {heading(group)}
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">{list.map((film) => filmRow(film))}</ul>
                </section>
              );
            })}

            {away.length + awayProjects.length > 0 && (
              <section className="mt-1 border-t border-line pt-2">
                <PixelButton aria-expanded={putAway} onClick={() => setPutAway((open) => !open)} className="flex min-h-10 w-full items-center gap-2 pr-3 pl-2 text-left text-ink-2">
                  {putAway ? <ChevronDown className="icon" aria-hidden /> : <ChevronRight className="icon" aria-hidden />}
                  <span className="flex-1">Archived</span>
                  <span className="text-[15px] tabular-nums">{away.length + awayProjects.length}</span>
                </PixelButton>
                {putAway && (
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    {awayProjects.map((project) => (
                      <li key={project.id}>
                        <Row label={project.name} menu={() => projectMenu(project)}>
                          <PixelButton onClick={() => setOpened(project.id)} className="flex min-h-10 w-full items-center gap-2 pr-11 pl-3 text-left font-medium text-ink-2">
                            <Folder className="icon" aria-hidden />
                            <span className="min-w-0 flex-1 truncate">{project.name}</span>
                          </PixelButton>
                        </Row>
                      </li>
                    ))}
                    {away.map((film) => filmRow(film))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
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

      <ProjectDialog id={opened} onClose={() => setOpened(null)} />
      <Dialog open={Boolean(asking)} onClose={() => setAsking(null)} title={asking?.kind === "project" ? "Delete this project?" : "Delete this film?"} className="max-w-[460px]">
        {asking && (
          <div className="grid gap-5 border-t border-line px-6 py-5">
            <p>
              {asking.kind === "project"
                ? `“${asking.name}” goes, with its notes and pictures. The films in it stay, on their own.`
                : `“${asking.name}” goes for good: its chat, every version and the finished videos kept with it. To only put it away, archive it.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="ink"
                onClick={() => {
                  const { kind, id } = asking;
                  setAsking(null);
                  if (kind === "project") void removeProject(id);
                  else void remove(id).then((gone) => gone && id === current && router.push("/films"));
                }}
              >
                Delete
              </Button>
              <Button variant="quiet" onClick={() => setAsking(null)}>
                Keep it
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </aside>
  );
}
