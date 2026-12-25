"use client";

import type { FilmAssets } from "@/film/render";
import { Still } from "@/film/Still";
import { shotSeconds } from "@/film/timing";
import { PROPS, type PropId, type Shot, type Storyboard } from "@/film/types";
import { newId } from "@/api/types";
import { GrowingText } from "@/ui/GrowingText";
import { ChevronDown, ChevronUp, Minus, MoreHorizontal, Plus, Trash } from "@/ui/icons";
import { Popover } from "@/ui/Popover";

type Edit = (change: (board: Storyboard) => Storyboard) => void;

interface ShotListProps {
  board: Storyboard;
  assets: FilmAssets | null;
  /** Leave out to show the list without controls. */
  onEdit?: Edit;
  onPick?: (index: number) => void;
  /** How many shots to show, for the walk-through on the landing page. */
  shown?: number;
  /** Tighter rows, for the same place. */
  dense?: boolean;
}

const FIELD =
  "rounded-md border border-transparent bg-transparent px-2 py-1 leading-snug hover:border-line focus:border-line placeholder:text-ink-2";
const ITEM = "press flex min-h-10 w-full items-center gap-3 rounded-lg px-2 text-left font-medium hover:bg-ground disabled:opacity-40";

function LengthControl({ board, shot, number, onEdit }: { board: Storyboard; shot: Shot; number: number; onEdit?: (next: Partial<Shot>) => void }) {
  const seconds = `${shotSeconds(board, shot).toFixed(1)} s`;
  if (!onEdit) return <span className="px-2 text-base tabular-nums">{seconds}</span>;
  return (
    <div className="inline-flex items-center rounded-lg border border-line">
      <button
        type="button"
        aria-label={`Make shot ${number} shorter`}
        disabled={shot.beats <= 2}
        onClick={() => onEdit({ beats: shot.beats - 1 })}
        className="press grid size-9 place-items-center rounded-lg hover:bg-ground disabled:opacity-40"
      >
        <Minus className="icon" aria-hidden />
      </button>
      <span className="min-w-12 text-center text-base tabular-nums">{seconds}</span>
      <button
        type="button"
        aria-label={`Make shot ${number} longer`}
        disabled={shot.beats >= 24}
        onClick={() => onEdit({ beats: shot.beats + 1 })}
        className="press grid size-9 place-items-center rounded-lg hover:bg-ground disabled:opacity-40"
      >
        <Plus className="icon" aria-hidden />
      </button>
    </div>
  );
}

export function ShotList({ board, assets, onEdit, onPick, shown = board.shots.length, dense = false }: ShotListProps) {
  const change = (index: number, next: Partial<Shot>) =>
    onEdit?.((b) => ({ ...b, shots: b.shots.map((shot, i) => (i === index ? { ...shot, ...next } : shot)) }));
  const move = (from: number, to: number) =>
    onEdit?.((b) => {
      const shots = [...b.shots];
      const [shot] = shots.splice(from, 1);
      shots.splice(to, 0, shot);
      return { ...b, shots };
    });

  return (
    <div className="@container">
      <ol>
        {board.shots.slice(0, shown).map((shot, i) => (
          <li
            key={shot.id}
            className={`grid gap-x-3 gap-y-1 border-t border-line px-4 ${
              dense
                ? "grid-cols-[72px_minmax(0,1fr)_auto] py-2"
                : "grid-cols-[88px_minmax(0,1fr)] py-3 @lg:grid-cols-[120px_minmax(0,1fr)_auto]"
            }`}
          >
            <button
              type="button"
              tabIndex={onPick ? 0 : -1}
              aria-label={`Show shot ${i + 1}`}
              onClick={() => onPick?.(i)}
              className="press self-start overflow-hidden rounded-md border border-line"
            >
              <Still board={board} index={i} assets={assets} />
            </button>

            <div className="min-w-0">
              {shot.kind !== "points" || shot.text ? (
                <GrowingText
                  value={shot.text}
                  readOnly={!onEdit}
                  aria-label={`Words in shot ${i + 1}`}
                  placeholder={shot.kind === "screen" ? "No words on this shot" : "Words on screen"}
                  onChange={(event) => change(i, { text: event.target.value.slice(0, 300) })}
                  className={`${FIELD} text-[17px] font-medium`}
                />
              ) : null}
              {shot.points && (
                <GrowingText
                  value={shot.points.join("\n")}
                  readOnly={!onEdit}
                  aria-label={`List in shot ${i + 1}, one per line`}
                  onChange={(event) =>
                    change(i, { points: event.target.value.split("\n").slice(0, 6).map((p) => p.slice(0, 100)) })
                  }
                  className={`${FIELD} text-base`}
                />
              )}
              {shot.note !== undefined && (
                <GrowingText
                  value={shot.note}
                  readOnly={!onEdit}
                  aria-label={`Small line in shot ${i + 1}`}
                  placeholder="Small line underneath"
                  onChange={(event) => change(i, { note: event.target.value.slice(0, 160) })}
                  className={`${FIELD} text-base text-ink-2`}
                />
              )}
            </div>

            <div className={`flex items-center gap-1 self-start ${dense ? "pt-1" : "col-start-2 pl-1 @lg:col-start-3 @lg:pl-0"}`}>
              <LengthControl board={board} shot={shot} number={i + 1} onEdit={onEdit && ((next) => change(i, next))} />
              {onEdit && (
                <Popover
                  label={`More for shot ${i + 1}`}
                  panelClassName="top-[calc(100%+4px)] right-0 w-56 p-2"
                  triggerClassName="icon-btn press"
                  trigger={<MoreHorizontal className="icon" aria-hidden />}
                >
                  {(close) => (
                    <>
                      <button type="button" className={ITEM} disabled={i === 0} onClick={() => (close(), move(i, i - 1))}>
                        <ChevronUp className="icon" aria-hidden />
                        Move up
                      </button>
                      <button
                        type="button"
                        className={ITEM}
                        disabled={i === board.shots.length - 1}
                        onClick={() => (close(), move(i, i + 1))}
                      >
                        <ChevronDown className="icon" aria-hidden />
                        Move down
                      </button>
                      <button
                        type="button"
                        className={ITEM}
                        disabled={board.shots.length < 2}
                        onClick={() => (close(), onEdit((b) => ({ ...b, shots: b.shots.filter((s) => s.id !== shot.id) })))}
                      >
                        <Trash className="icon" aria-hidden />
                        Remove
                      </button>
                      {shot.kind === "title" && (
                        <label className="mt-1 grid gap-1 px-2 pt-1 pb-2 text-base">
                          Picture
                          <select
                            value={shot.prop ?? ""}
                            onChange={(event) => change(i, { prop: (event.target.value || undefined) as PropId | undefined })}
                            className="min-h-10 rounded-lg border border-line bg-surface px-2"
                          >
                            <option value="">None</option>
                            {Object.entries(PROPS).map(([id, name]) => (
                              <option key={id} value={id}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                </Popover>
              )}
            </div>
          </li>
        ))}
      </ol>
      {onEdit && (
        <div className="border-t border-line px-4 py-2">
          <button
            type="button"
            className="press inline-flex min-h-10 items-center gap-2 rounded-lg px-2 font-medium hover:bg-ground"
            onClick={() =>
              onEdit((b) => {
                const at = b.shots.at(-1)?.kind === "end" ? b.shots.length - 1 : b.shots.length;
                const shots = [...b.shots];
                shots.splice(at, 0, { id: newId(), kind: "title", text: "New line", beats: 4 });
                return { ...b, shots };
              })
            }
          >
            <Plus className="icon" aria-hidden />
            Add a shot
          </button>
        </div>
      )}
    </div>
  );
}
