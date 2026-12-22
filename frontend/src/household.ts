import { tr } from "./locale";
import type { Detail, Feature } from "./fusion";
import {
  type Answers,
  type Condition,
  type Report,
  type Room,
  rooms,
} from "./api";

export type Space = {
  frames?: import("./PhotoNotes").Frame[];
  id: string;
  room: Room;
  displayName?: string;
  source: "manual" | "vision" | "sample";
  answers: Answers;
  details?: Partial<Record<Detail, boolean>>;
  origins?: Partial<Record<Feature, string>>;
  visual?: string[];
  cues?: Record<string, string>;
  photoCount?: number;
};
export type Snapshot = {
  mode: "demo" | "live";
  revision: number;
  spaces: Space[];
};
export type Resident = {
  difficulties?: import("./Difficulties").Difficulty[];
  activities?: Record<string, Record<string, string>>;
  incidents?: Record<string, string[]>;
  id: string;
  revision: number;
  conditions: Condition[];
  transfer: "unknown" | "independent" | "support" | "assisted";
  balance: "unknown" | "steady" | "unsteady";
  care: "unknown" | "alone" | "family" | "helper";
};
export type Person = {
  label: string;
  resident: Resident;
  budgets: Record<string, number>;
};
export type HomeReport = {
  revision: number;
  resident_id: string;
  resident_revision: number;
  reports: Record<string, Report | Pick<Report, "trace_id" | "checks">>;
};

export function newPerson(index: number, conditions: Condition[] = []): Person {
  return {
    label: tr("长者 ") + index,
    budgets: {},
    resident: {
      id: "p" + index,
      revision: 1,
      conditions,
      transfer: "unknown",
      balance: "unknown",
      care: "unknown",
    },
  };
}
export function commitSpace(
  home: Snapshot | undefined,
  space: Space,
): Snapshot {
  const spaces = home?.spaces ?? [];
  const mode = space.source === "sample" ? "demo" : "live";
  if (home && home.mode !== mode) throw Error(tr("请分开使用示例与实拍数据"));
  return {
    mode,
    revision: (home?.revision ?? 0) + 1,
    spaces: spaces.some((s) => s.id === space.id)
      ? spaces.map((s) => (s.id === space.id ? space : s))
      : [...spaces, space],
  };
}
export function labelFor(home: Snapshot, space: Space) {
  if (space.displayName) return space.displayName;
  const same = home.spaces.filter((s) => s.room === space.room);
  return (
    rooms[space.room][0] +
    (same.length > 1
      ? " " + (same.findIndex((s) => s.id === space.id) + 1)
      : "")
  );
}
export function assessment(home: Snapshot, person: Person, legacy = false) {
  return {
    home: {
      ...home,
      spaces: home.spaces.map(
        ({ id, room, source, answers, details, visual }) => ({
          id,
          room,
          source,
          answers,
          details,
          visual,
        }),
      ),
    },
    ...(legacy
      ? {
          resident: person.resident,
          budgets: Object.fromEntries(
            home.spaces.map((s) => [s.id, person.budgets[s.id] ?? 300]),
          ),
        }
      : {
          resident: {
            ...person.resident,
            activities: person.resident.activities ?? {},
          },
        }),
  };
}
