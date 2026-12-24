// Browser data can disappear: this asks the browser to keep it and reminds the
// player to download a copy. Dates have their own key, so the save format does not
// change; when storage is unavailable there is simply no reminder.
export const SAFETY_KEY = 'gc-planner:copy-reminder';
export const REMIND_AFTER_MS = 14 * 86400000;

export function createDataSafety({ storage, manager = null, now = Date.now }) {
  let postponed = false; // "Later" holds for this visit even if it could not be stored
  const read = () => {
    try { const data = JSON.parse(storage.getItem(SAFETY_KEY)); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }
    catch { return {}; }
  };
  const write = changes => { try { storage.setItem(SAFETY_KEY, JSON.stringify({ ...read(), ...changes })); } catch {} };
  // Milliseconds since a stored date; null for a missing, damaged or future one (the clock was changed).
  const since = value => { const passed = now() - Date.parse(value); return passed >= 0 ? passed : null; };
  const stamp = () => new Date(now()).toISOString();
  /** Time since the last copy or the profile's creation, whichever is later. */
  const waiting = () => { const { createdAt, copiedAt } = read(), known = [since(createdAt), since(copiedAt)].filter(ms => ms !== null); return known.length ? Math.min(...known) : null; };
  return {
    /** For a profile made before dates were kept: the count starts now. */
    watch() { if (waiting() === null) write({ createdAt: stamp() }); },
    created() {
      const asked = read().persistAsked === true;
      write({ createdAt: stamp(), persistAsked: true });
      if (asked) return;
      // The browser may ask the player or refuse; neither matters for the app.
      try { manager?.persist?.()?.catch?.(() => {}); } catch {}
    },
    copied() { postponed = false; write({ copiedAt: stamp(), laterAt: null }); },
    later() { postponed = true; write({ laterAt: stamp() }); },
    isDue() {
      if (postponed || (waiting() ?? 0) < REMIND_AFTER_MS) return false;
      const paused = since(read().laterAt ?? undefined);
      return paused === null || paused >= REMIND_AFTER_MS;
    }
  };
}
