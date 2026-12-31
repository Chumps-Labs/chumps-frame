"use client";

import { useCallback, useState } from "react";
import { PixelButton } from "@/ui/Button";
import { ChevronDown, Folder, FolderPlus } from "@/ui/icons";
import { Menu, type MenuSpot } from "@/ui/Menu";
import { ProjectDialog } from "./ProjectDialog";
import { useStudio } from "./store";

/** Above the message box: the project a new film will belong to. */
export function ProjectPicker() {
  const projects = useStudio((s) => s.projects);
  const chosen = useStudio((s) => s.draft.project);
  const { setDraft, addProject } = useStudio.getState();
  const [spot, setSpot] = useState<MenuSpot | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const close = useCallback(() => setSpot(null), []);
  const live = projects.filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name));
  const project = live.find((p) => p.id === chosen);
  const holds = project && [project.notes.trim() && "its notes", project.pictures.length && `${project.pictures.length} picture${project.pictures.length > 1 ? "s" : ""}`].filter(Boolean).join(" and ");

  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <PixelButton
        aria-haspopup="menu"
        aria-expanded={Boolean(spot)}
        aria-label={`Project: ${project?.name ?? "none"}`}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setSpot({ x: box.left, y: box.bottom + 4 });
        }}
        className="-ml-2 flex min-h-10 max-w-full items-center gap-2 px-2 text-left font-medium"
      >
        <Folder className="icon" aria-hidden />
        <span className="min-w-0 truncate">{project?.name ?? "No project"}</span>
        <ChevronDown className="icon" aria-hidden />
      </PixelButton>
      {holds && <span className="text-base text-ink-2">Starts with {holds}.</span>}
      {spot && (
        <Menu
          at={spot}
          label="Project of the new film"
          onClose={close}
          items={[
            { label: "No project", checked: !project, onSelect: () => setDraft({ project: undefined }) },
            ...live.map((p) => ({ label: p.name, checked: p.id === chosen, onSelect: () => setDraft({ project: p.id }) })),
            {
              label: "New project",
              icon: <FolderPlus className="icon" aria-hidden />,
              onSelect: () => {
                const made = addProject("New project");
                setDraft({ project: made.id });
                setOpened(made.id);
              },
            },
          ]}
        />
      )}
      <ProjectDialog id={opened} onClose={() => setOpened(null)} />
    </div>
  );
}
