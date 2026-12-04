import type {
  LngLat,
  RoadEvent,
  RoadEventKind,
} from "~/features/traffic/road-event";
import type { ArcFeature } from "~/features/traffic/server/arcgis";
import { ACTIVE_NOW, queryLayer } from "~/features/traffic/server/arcgis";

const EFFECTS: Record<string, RoadEventKind> = {
  COMPLETE_CLOSURE: "closure",
  ONE_WAY_CLOSED: "one-way-closed",
  SPEED_LIMITED: "speed-limited",
};

const EFFECT_TITLES: Record<RoadEventKind, string> = {
  closure: "Tee suletud",
  "one-way-closed": "Üks suund suletud",
  "speed-limited": "Kiirus piiratud",
  roadworks: "Teetööd",
  camera: "Kiiruskaamera",
};

function lineOf(feature: ArcFeature): LngLat[] | null {
  const g = feature.geometry;
  if (!g) return null;
  if (g.type === "LineString") return g.coordinates;
  if (g.type === "MultiLineString") return g.coordinates.flat();
  return null;
}

function middle(line: LngLat[]): LngLat {
  return line[Math.floor(line.length / 2)]!;
}

function text(value: string | number | null | undefined) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function isoDate(value: string | number | null | undefined) {
  return typeof value === "number" ? new Date(value).toISOString() : null;
}

// "Kiirus piiratud 50 km/h" in the free text is the only place the limit is written.
export function speedFromText(value: string): number | null {
  const match = /(\d{2,3})\s*km\/h/i.exec(value);
  return match ? Number(match[1]) : null;
}

/** Restrictions in force now on national roads: closures, one-way closures, speed limits. */
export async function loadRestrictions(): Promise<RoadEvent[]> {
  const features = await queryLayer(
    "restrictions_traffic/MapServer/1",
    ACTIVE_NOW,
    "objectid,road_name,cause,effect,extra_info,date_to",
  );
  return features.flatMap((feature) => {
    const line = lineOf(feature);
    if (!line?.length) return [];
    const p = feature.properties;
    const kind = EFFECTS[text(p.effect)] ?? "roadworks";
    const detail = [text(p.extra_info), text(p.detour_comment)]
      .filter(Boolean)
      .join(" ");
    return [
      {
        id: `tt-r-${text(p.objectid)}`,
        kind,
        position: middle(line),
        line,
        title: `${EFFECT_TITLES[kind]} · ${text(p.road_name)}`,
        detail,
        kmh: kind === "speed-limited" ? speedFromText(detail) : null,
        until: isoDate(p.date_to),
        source: "tarktee" as const,
      },
    ];
  });
}

/** Fixed speed cameras on national roads. */
export async function loadCameras(): Promise<RoadEvent[]> {
  const features = await queryLayer(
    "speed_cameras/MapServer/0",
    "1=1",
    "objectid,road_name,site_name,speed_limit",
  );
  return features.flatMap((feature) => {
    if (feature.geometry?.type !== "Point") return [];
    const p = feature.properties;
    return [
      {
        id: `tt-c-${text(p.objectid)}`,
        kind: "camera" as const,
        position: feature.geometry.coordinates,
        line: null,
        title: `${EFFECT_TITLES.camera} · ${text(p.site_name) || text(p.road_name)}`,
        detail: text(p.road_name),
        kmh: typeof p.speed_limit === "number" ? p.speed_limit : null,
        until: null,
        source: "tarktee" as const,
      },
    ];
  });
}

/** Street works and temporary closures in Tallinn, from the city's permit register. */
export async function loadTallinnWorks(): Promise<RoadEvent[]> {
  const features = await queryLayer(
    "restrictions_tallinn/MapServer/0",
    "start_time <= CURRENT_TIMESTAMP AND end_time >= CURRENT_TIMESTAMP",
    "id,name,work_type,description,address,end_time",
  );
  return features.flatMap((feature) => {
    if (feature.geometry?.type !== "Point") return [];
    const p = feature.properties;
    const closed = /sulgemine/i.test(text(p.work_type));
    return [
      {
        id: `tln-${text(p.id)}`,
        kind: closed ? ("closure" as const) : ("roadworks" as const),
        position: feature.geometry.coordinates,
        line: null,
        title: `${text(p.work_type)} · ${text(p.address)}`,
        detail: text(p.description),
        kmh: null,
        until: isoDate(p.end_time),
        source: "tallinn" as const,
      },
    ];
  });
}
