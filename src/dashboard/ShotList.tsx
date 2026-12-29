"use client";

import type { FilmAssets } from "@/film/render";
import { Still } from "@/film/Still";
import { shotSeconds } from "@/film/timing";
import { PROPS, type PropId, type Shot, type Storyboard } from "@/film/types";
import { newId } from "@/api/types";
import { PixelButton } from "@/ui/Button";
import { GrowingText } from "@/ui/GrowingText";
import { ChevronDown, ChevronUp, Minus, MoreHorizontal, Plus, Trash } from "@/ui/icons";
import { Popover } from "@/ui/Popover";

type Edit = (change: (board: Storyboard) => Storyboard) => void;

/** Engine shots allow a set number of lines of a set length. */
const fit = (value: string, limit: Shot["limit"]) =>
  limit
    ? value
        .split("\n")
        .slice(0, limit[1])
        .map((line) => line.slice(0, limit[0]))
        .join("\n")
    : value.slice(0, 300);

interface ShotListProps {
  board: Storyboard;
  assets: FilmAssets | null;
  /** Leave out to show the list without controls. */
  onEdit?: Edit;
  onPick?: (index: number) => void;
}

const FIELD =
  "overflow-hidden rounded-md border border-transparent bg-transparent px-2 py-1 leading-snug hover:border-line focus:border-line placeholder:text-ink-2";
const ITEM = "flex min-h-10 w-full items-center gap-3 px-2 text-left font-medium disabled:opacity-40";

function LengthControl({ board, shot, number, onEdit }: { board: Storyboard; shot: Shot; number: number; onEdit?: (next: Partial<Shot>) => void }) {
  const seconds = `${shotSeconds(board, shot).toFixed(1)} s`;
  if (!onEdit) return <span className="px-2 text-base tabular-nums">{seconds}</span>;
  return (
    <div className="pixel-frame inline-flex items-center">
      <PixelButton
        data-tap="tick"
        aria-label={`Make shot ${number} shorter`}
        disabled={shot.beats <= 2}
        onClick={() => onEdit({ beats: shot.beats - 1 })}
        className="grid size-9 place-items-center disabled:opacity-40"
      >
        <Minus className="icon" aria-hidden />
      </PixelButton>
      <span className="min-w-12 text-center text-base tabular-nums">{seconds}</span>
      <PixelButton
        data-tap="tick"
        aria-label={`Make shot ${number} longer`}
        disabled={shot.beats >= 24}
        onClick={() => onEdit({ beats: shot.beats + 1 })}
        className="grid size-9 place-items-center disabled:opacity-40"
      >
        <Plus className="icon" aria-hidden />
      </PixelButton>
    </div>
  );
}

export function ShotList({ board, assets, onEdit, onPick }: ShotListProps) {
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
        {board.shots.map((shot, i) => (
          <li
            key={shot.id}
            className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line px-4 py-3 @lg:grid-cols-[120px_minmax(0,1fr)_auto]"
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
              {shot.label && (
                <p className="px-2 text-[15px] text-ink-2">
                  {i + 1}. {shot.label}
                </p>
              )}
              {shot.kind !== "points" || shot.text ? (
                <GrowingText
                  value={shot.text}
                  readOnly={!onEdit || shot.locked}
                  aria-label={`Words in shot ${i + 1}`}
                  placeholder={shot.kind === "screen" ? "No words on this shot" : "Words on screen"}
                  onChange={(event) => change(i, { text: fit(event.target.value, shot.limit) })}
                  className={`${FIELD} text-[17px] font-medium`}
                />
              ) : null}
              {shot.locked && <p className="px-2 text-[15px] text-ink-2">Drawn scene. To change it, ask: “shot {i + 1}: …”</p>}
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

            <div className="col-start-2 flex flex-wrap items-center gap-1 self-start pl-1 @lg:col-start-3 @lg:pl-0">
              <LengthControl board={board} shot={shot} number={i + 1} onEdit={onEdit && ((next) => change(i, next))} />
              {onEdit && (
                <Popover
                  label={`More for shot ${i + 1}`}
                  panelClassName="top-[calc(100%+4px)] right-0 w-56 p-2"
                  triggerClassName="icon-btn"
                  trigger={<MoreHorizontal className="icon" aria-hidden />}
                >
                  {(close) => (
                    <>
                      <PixelButton className={ITEM} disabled={i === 0} onClick={() => (close(), move(i, i - 1))}>
                        <ChevronUp className="icon" aria-hidden />
                        Move up
                      </PixelButton>
                      <PixelButton
                        className={ITEM}
                        disabled={i === board.shots.length - 1}
                        onClick={() => (close(), move(i, i + 1))}
                      >
                        <ChevronDown className="icon" aria-hidden />
                        Move down
                      </PixelButton>
                      <PixelButton
                        className={ITEM}
                        data-tap="cut"
                        disabled={board.shots.length < 2}
                        onClick={() => (close(), onEdit((b) => ({ ...b, shots: b.shots.filter((s) => s.id !== shot.id) })))}
                      >
                        <Trash className="icon" aria-hidden />
                        Remove
                      </PixelButton>
                      {shot.kind === "title" && !board.engine && (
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
          {board.engine && <p className="px-2 pt-1 text-[15px] text-ink-2">Put *stars* around words to give them weight.</p>}
          <PixelButton
            data-tap="snap"
            className="inline-flex min-h-10 items-center gap-2 px-2 font-medium"
            onClick={() =>
              onEdit((b) => {
                const at = b.shots.at(-1)?.kind === "end" ? b.shots.length - 1 : b.shots.length;
                const shots = [...b.shots];
                shots.splice(at, 0, { id: newId(), kind: "title", text: "New line", beats: 4, ...(b.engine && { label: "Big words", limit: [40, 3] }) });
                return { ...b, shots };
              })
            }
          >
            <Plus className="icon" aria-hidden />
            Add a shot
          </PixelButton>
        </div>
      )}
    </div>
  );
}
