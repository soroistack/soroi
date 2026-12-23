package dev.soroi.alarm;

import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.List;
import java.util.TimeZone;

/**
 * When alarms ring. Plain Java without Android, so `android-times.test.ts` can run it with only a JDK
 * and compare it with the times the app shows.
 */
public final class AlarmTimes {
  // A phone that was off or whose clock jumped still rings an alarm it missed by up to an hour.
  static final long LATE_MS = 60 * 60_000L;

  private AlarmTimes() {}

  /** The first ring after `from`. days holds ISO weekdays (1 = Monday). No days means any day. */
  static long next(int hour, int minute, List<Integer> days, long from, TimeZone zone) {
    for (int offset = 0; offset <= 7; offset++) {
      Calendar date = new GregorianCalendar(zone);
      date.setTimeInMillis(from);
      date.add(Calendar.DAY_OF_YEAR, offset);
      long at = at(day(date), hour, minute, zone);
      // Calendar counts Sunday as 1. ISO counts Monday as 1 and Sunday as 7.
      int iso = (date.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1;
      if (at > from && (days.isEmpty() || days.contains(iso))) return at;
    }
    throw new IllegalArgumentException("No such weekday: " + days);
  }

  /**
   * When to ring after a restart or a clock or time zone change. plannedDay is the day of the ring that
   * was set before, as yyyymmdd (0 when unknown). The result is `now` for a ring that was just missed.
   */
  static long again(
      int hour, int minute, List<Integer> days, int plannedDay, long now, TimeZone zone) {
    if (plannedDay != 0) {
      long planned = at(plannedDay, hour, minute, zone);
      if (planned <= now && now - planned <= LATE_MS) return now;
    }
    return next(hour, minute, days, now, zone);
  }

  /** The day of a ring in the phone's time zone, as yyyymmdd. */
  static int day(long at, TimeZone zone) {
    Calendar date = new GregorianCalendar(zone);
    date.setTimeInMillis(at);
    return day(date);
  }

  private static int day(Calendar date) {
    return date.get(Calendar.YEAR) * 10_000
        + (date.get(Calendar.MONTH) + 1) * 100
        + date.get(Calendar.DAY_OF_MONTH);
  }

  private static long at(int day, int hour, int minute, TimeZone zone) {
    Calendar time = new GregorianCalendar(zone);
    time.clear();
    time.set(day / 10_000, day / 100 % 100 - 1, day % 100, hour, minute);
    long at = time.getTimeInMillis();
    // When summer time ends, an hour comes twice. Calendar picks the second one. The alarm rings at the first.
    time.setTimeInMillis(at - 60 * 60_000L);
    boolean twice = time.get(Calendar.HOUR_OF_DAY) == hour && time.get(Calendar.MINUTE) == minute;
    return twice ? at - 60 * 60_000L : at;
  }
}
