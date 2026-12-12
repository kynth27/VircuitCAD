import { useState, useEffect, useReducer } from "react";
import { useCircuitStore } from "../store/circuitStore.js";

export function DamageControls() {
  const engine = (window as any).__LCD_DAMAGE_ENGINE__;
  const [open, setOpen] = useState(false);
  const [, force] = useReducer((value) => value + 1, 0);
  const selectedPartId = useCircuitStore((state) => state.selectedPartIds[0] ?? null);

  useEffect(() => {
    engine?.subscribe?.(() => force());
  }, [engine]);

  const snapshot = engine?.snapshot?.() ?? null;
  const failedCount = snapshot?.failedParts.length ?? 0;
  const warningCount = snapshot?.states?.filter((state: any) => state.status === "warning").length ?? 0;

  const setSetting = (key: string, value: any) => {
    engine?.setSettings?.({ [key]: value });
  };

  const label =
    failedCount > 0
      ? `Damage ${failedCount}`
      : warningCount > 0
        ? `Stress ${warningCount}`
        : "Damage";

  return (
    <div className="cb-damage-cluster">
      <button
        type="button"
        className={failedCount > 0 ? "cb-damage-button has-failure" : "cb-damage-button"}
        data-testid="damage-button"
        title="Damage simulation settings and log"
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open && (
        <div className="cb-damage-panel" data-testid="damage-panel">
          <div className="cb-damage-title">Electrical stress</div>
          <div className="cb-damage-row">
            <span>Speed</span>
            {["demo", "realistic"].map((mode) => (
              <button
                key={mode}
                type="button"
                className={
                  snapshot?.settings?.damageTimeScale === mode
                    ? "cb-damage-chip is-active"
                    : "cb-damage-chip"
                }
                onClick={() => setSetting("damageTimeScale", mode)}
              >
                {mode}
              </button>
            ))}
          </div>
          <label className="cb-damage-check">
            <input
              type="checkbox"
              checked={snapshot?.settings?.effects ?? true}
              onChange={(event) => setSetting("effects", event.target.checked)}
            />
            Visual effects
          </label>
          <label className="cb-damage-check">
            <input
              type="checkbox"
              checked={snapshot?.settings?.pauseOnFailure ?? false}
              onChange={(event) => setSetting("pauseOnFailure", event.target.checked)}
            />
            Pause on failure
          </label>
          <div className="cb-damage-row">
            <span>Failed parts</span>
            <span className="cb-damage-count">{failedCount}</span>
          </div>
          <div className="cb-damage-log" data-testid="damage-log">
            {(snapshot?.events ?? [])
              .slice(-8)
              .reverse()
              .map((event: any) => (
                <div key={event.id} className={`cb-damage-event is-${event.severity}`}>
                  {`${(event.simMs / 1e3).toFixed(1)}s · ${event.message}`}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
