import * as React from "react";
import { ConvertUI } from "@/components/OperationUIs/ConvertUI/ConvertUI.tsx";
import { RecoverUI } from "@/components/OperationUIs/RecoverUI.tsx";
import { SoundfontUI } from "@/components/OperationUIs/SoundfontUI.tsx";

const TABS = [
  { id: "convert", label: "Convert", UI: ConvertUI },
  { id: "recover", label: "Recover", UI: RecoverUI },
  { id: "soundfont", label: "Render SoundFont", UI: SoundfontUI },
] as const;

/** The index of the tab named by the URL hash (`#recover`), or 0 if none. */
function tabFromHash(): number {
  const id = decodeURIComponent(window.location.hash.slice(1)).toLowerCase();
  return Math.max(
    TABS.findIndex((tab) => tab.id === id),
    0,
  );
}

/**
 * Tabs for each operation. Every panel stays mounted, so switching tabs keeps
 * its inputs, results and any running operation.
 *
 * The current tab is mirrored in the URL hash (`#convert`, `#recover`,
 * `#soundfont`), so a link with a hash opens that tab. Switching tabs replaces
 * the history entry rather than adding one.
 */
export function OperationTabs({ ready }: { ready: boolean }): React.ReactNode {
  const [current, setCurrentState] = React.useState(tabFromHash);
  const tabRefs = React.useRef<(HTMLButtonElement | null)[]>([]);

  React.useEffect(() => {
    const onHashChange = () => setCurrentState(tabFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function setCurrent(index: number) {
    setCurrentState(index);
    const url = new URL(window.location.href);
    url.hash = TABS[index].id;
    window.history.replaceState(window.history.state, "", url);
  }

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
