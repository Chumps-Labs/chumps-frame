"use client";

import { Button } from "@/ui/Button";
import { isKeyAi } from "@/api/studioTypes";
import { KeyAndModel, ModelAndEffort, settable } from "./AiOptions";
import { AI_GROUPS, Dot } from "./AiPicker";
import { useStudio } from "./store";

/** Who can plan films, the model and reasoning of each, and your own API keys. The same choices are in the menu beside Send. */
export function AiSettings() {
  const studio = useStudio((s) => s.studio);
  const { refreshStudio } = useStudio.getState();
  return (
    <>
      <p className="text-base">
        {studio?.engine ? "Chumps Motion is running: films are planned, checked and rendered by the engine." : "Chumps Motion is not running. Start it with npm run local."}
      </p>
      {AI_GROUPS.map(({ id, title, has }) => {
        const list = studio?.providers.filter(has) ?? [];
        return (
          list.length > 0 && (
            <section key={id} className="grid gap-4">
              <h4 className="font-medium text-ink-2">{title}</h4>
              <ul className="grid gap-5">
                {list.map((p) => (
                  <li key={p.id} className="flex items-start gap-3">
                    <Dot on={p.ready} />
                    <div className="grid min-w-0 flex-1 gap-3">
                      <div>
                        <span className="block font-medium">{p.name}</span>
                        <span className="block text-base text-ink-2">{p.note}</span>
                      </div>
                      {isKeyAi(p.id) ? <KeyAndModel provider={p} /> : settable(p) && <ModelAndEffort provider={p} />}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <div>
        <Button variant="secondary" size="m" onClick={() => refreshStudio(true)}>
          Check again
        </Button>
      </div>
    </>
  );
}
