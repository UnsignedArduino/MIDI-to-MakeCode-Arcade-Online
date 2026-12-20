import * as React from "react";
import { ConvertUI } from "@/components/OperationUIs/ConvertUI/ConvertUI.tsx";
import { RecoverUI } from "@/components/OperationUIs/RecoverUI.tsx";
import { SoundfontUI } from "@/components/OperationUIs/SoundfontUI.tsx";

const TABS = [
  { id: "convert", label: "Convert", UI: ConvertUI },
  { id: "recover", label: "Recover", UI: RecoverUI },
  { id: "soundfont", label: "Render SoundFont", UI: SoundfontUI },
] as const;

/**
 * Tabs for each operation. Every panel stays mounted, so switching tabs keeps
 * its inputs, results and any running operation.
 */
export function OperationTabs({ ready }: { ready: boolean }): React.ReactNode {
  const [current, setCurrent] = React.useState(0);
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent) {
    const last = TABS.length - 1;
    let next: number;
    if (e.key === "ArrowRight") next = current === last ? 0 : current + 1;
    else if (e.key === "ArrowLeft") next = current === 0 ? last : current - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    else return;
    e.preventDefault();
    setCurrent(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <>
      <div className="nav nav-tabs mb-3" role="tablist" aria-label="Operations">
        {TABS.map(({ id, label }, i) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            className={`nav-link ${i === current ? "active" : ""}`}
            type="button"
            role="tab"
            id={`${id}-tab`}
            aria-controls={`${id}-panel`}
            aria-selected={i === current}
            tabIndex={i === current ? 0 : -1}
            onClick={() => setCurrent(i)}
            onKeyDown={onKeyDown}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="tab-content">
        {TABS.map(({ id, UI }, i) => (
          <div
            key={id}
            className={`tab-pane ${i === current ? "active" : ""}`}
            role="tabpanel"
            id={`${id}-panel`}
            aria-labelledby={`${id}-tab`}
          >
            <UI ready={ready} />
          </div>
        ))}
      </div>
    </>
  );
}
