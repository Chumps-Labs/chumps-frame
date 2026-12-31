"use client";

import { useRef, useState } from "react";
import type { PictureRef, Project } from "@/api/types";
import { isImage, readImage } from "@/api/videoFrames";
import { Button, IconButton } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Close, Images } from "@/ui/icons";
import { useStudio } from "./store";

const MOST = 6;

/** What a project holds: its name, what every film in it should know, and pictures of the product that every new film starts with. */
function Fields({ project, onClose }: { project: Project; onClose: () => void }) {
  const [name, setName] = useState(project.name);
  const [notes, setNotes] = useState(project.notes);
  const [pictures, setPictures] = useState<PictureRef[]>(project.pictures);
  const [problem, setProblem] = useState("");
  const files = useRef<HTMLInputElement>(null);

  const add = async (list: File[]) => {
    const images = list.filter(isImage).slice(0, MOST - pictures.length);
    if (!images.length) return setProblem(pictures.length >= MOST ? `A project holds up to ${MOST} pictures.` : "Use images here.");
    setProblem("");
    try {
      const read = await Promise.all(images.map(readImage));
      setPictures((have) => [...have, ...read]);
    } catch {
      setProblem("That picture could not be read.");
    }
  };

  return (
    <form
      className="grid gap-5 border-t border-line px-6 py-5"
      onSubmit={(event) => {
        event.preventDefault();
        useStudio.getState().changeProject(project.id, { name: name.trim().slice(0, 80) || project.name, notes: notes.slice(0, 6000), pictures });
        onClose();
      }}
    >
      <label className="grid gap-2">
        <span className="font-medium">Name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="off" className="min-h-11 w-full rounded-lg border border-line px-3" />
      </label>
      <label className="grid gap-2">
        <span className="font-medium">Notes for every film</span>
        <span className="text-base text-ink-2">What you sell, who it is for, words you like, things never to say. Each new film in this project is told.</span>
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={6} maxLength={6000} className="scroll-thin w-full resize-y rounded-lg border border-line px-3 py-2" />
      </label>
      <div className="grid gap-2">
        <span className="font-medium">Pictures of the product</span>
        <span className="text-base text-ink-2">Every new film starts with them. A photo on a plain background becomes the product in 3D.</span>
        <ul className="flex flex-wrap gap-2">
          {pictures.map((picture) => (
            <li key={picture.id} className="relative overflow-hidden rounded-lg border border-line">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture.data} alt="" className="h-20 w-24 object-contain" />
              <span className="absolute top-0 right-0">
                <IconButton label="Remove picture" onClick={() => setPictures((have) => have.filter((p) => p.id !== picture.id))}>
                  <Close className="icon" aria-hidden />
                </IconButton>
              </span>
            </li>
          ))}
        </ul>
        <input
          ref={files}
          type="file"
          hidden
          multiple
          accept="image/*"
          onChange={() => {
            void add([...(files.current?.files ?? [])]);
            if (files.current) files.current.value = "";
          }}
        />
        <span>
          <Button variant="secondary" size="m" onClick={() => files.current?.click()}>
            <Images className="icon" aria-hidden />
            Add pictures
          </Button>
        </span>
        {problem && <p className="text-base text-bad">{problem}</p>}
      </div>
      <div className="flex gap-2">
        <Button type="submit">Save</Button>
        <Button variant="quiet" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function ProjectDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const project = useStudio((s) => s.projects.find((p) => p.id === id));
  return (
    <Dialog open={Boolean(project)} onClose={onClose} title="Project" className="max-w-[560px]">
      {project && <Fields key={project.id} project={project} onClose={onClose} />}
    </Dialog>
  );
}
