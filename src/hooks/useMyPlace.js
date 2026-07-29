import { useMemo } from "react";
import { bestPlace } from "../utils/timeline";

/**
 * Where the signed-in user is in a queue — across every station, so the home
 * screen can answer "when is my turn" from one card instead of mounting six.
 *
 * `myPlace` in the handoff. Null when the user is not queued anywhere. The
 * choice of *which* queue lives in `bestPlace` so it can be checked without a
 * renderer; this is only the memo around it. The ETA it carries is for ranking
 * — the live countdown is recomputed by the caller against its own clock, since
 * this memo does not re-run on the minute.
 */
export const useMyPlace = (stations, userName, avgSessionMin = 60) =>
  useMemo(
    () => bestPlace(stations, userName, avgSessionMin),
    [stations, userName, avgSessionMin]
  );

export default useMyPlace;
