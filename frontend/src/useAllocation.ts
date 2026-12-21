import { useEffect, useState } from "react";
import { post } from "./api";
import type { Job, plan } from "./planning";
import {
  allocationInput,
  expectedAllocation,
  allocationMatches,
} from "./decision";

type Allocation = ReturnType<typeof expectedAllocation>;

// Only send anonymous task keys, grades and price inputs. Never attach household photos.
export function useAllocation(
  jobs: Job[],
  limit: number | undefined,
  local: ReturnType<typeof plan>,
  enabled = true,
) {
  const key = JSON.stringify(allocationInput(jobs, limit));
  const [reply, save] = useState<{ key: string; data?: Allocation }>();
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let active = true;
    const debounce = setTimeout(async () => {
      try {
        const data = await post<Allocation>(
          "v2/allocation",
          JSON.parse(key),
          controller.signal,
        );
        if (active) save({ key, data });
      } catch {
        if (active) save({ key });
      }
    }, 150);
    const timeout = setTimeout(() => controller.abort(), 5000);
    return () => {
      active = false;
      clearTimeout(debounce);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [enabled, key]);
  if (reply?.key !== key) return {};
  if (!reply.data) return { offline: true };
  const expected = expectedAllocation(jobs, limit, local);
  const ok = allocationMatches(expected, reply.data);
  return ok ? { verified: true } : { offline: true, mismatch: true };
}
