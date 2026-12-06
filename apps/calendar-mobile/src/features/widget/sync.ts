import type { Widget } from "expo-widgets";
import type { Agenda, CalendarList } from "~/features/api/types";
import type { AgendaWidgetProps } from "~/features/widget/agenda";
import { useQuery } from "@tanstack/react-query";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";
import { query } from "~/features/api/client";
import { phoneTimeZone } from "~/features/api/queries";
import { addDays, todayIn } from "~/features/views/days";
import { itemsByDay } from "~/features/views/items";
import { SIGNED_OUT, widgetTimeline } from "~/features/widget/agenda";

let loaded: Widget<AgendaWidgetProps> | null | undefined;

// Expo Go has no widget module, and loading the widget there throws. So it loads on first use.
function agendaWidget() {
  if (loaded !== undefined) return loaded;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    loaded = null;
    return loaded;
  }
  try {
    loaded = (
      require("./components/AgendaWidget") as {
        default: Widget<AgendaWidgetProps> | null;
      }
    ).default;
  } catch {
    loaded = null;
  }
  return loaded;
}

// The widget shows the coming week. It reads no server itself, so the app sends it what is ahead.
async function refreshWidget() {
  const widget = agendaWidget();
  if (!widget) return null;
  const timeZone = phoneTimeZone();
  const start = todayIn(timeZone);
  const end = addDays(start, 8);
  const [list, agenda] = await Promise.all([
    query<CalendarList>("calendars.list"),
    query<Agenda>("events.agenda", { start, end, timeZone }),
  ]);
  const days = itemsByDay(
    agenda,
    {
      calendars: list.calendars,
      notesActive: list.notesActive,
      holidaysActive: list.holidays.active,
    },
    start,
    end,
    timeZone,
  );
  const timeline = widgetTimeline(days, new Date(), timeZone);
  // Only iOS has timelines. Android shows the newest snapshot until the app sends another.
  if (Platform.OS === "ios") widget.updateTimeline(timeline);
  else if (timeline[0]) widget.updateSnapshot(timeline[0].props);
  return Date.now();
}

/**
 * Keeps the home screen widget current while the app runs. Every change in the app refreshes
 * all queries, this one too, so the widget follows at once.
 */
export function useWidgetSync() {
  useQuery({
    queryKey: ["widget"],
    queryFn: refreshWidget,
    enabled: agendaWidget() !== null,
    staleTime: 60_000,
    refetchInterval: 15 * 60_000,
  });
}

/** After sign-out the widget must not keep showing the last person's events. */
export function clearWidget() {
  agendaWidget()?.updateSnapshot(SIGNED_OUT);
}
