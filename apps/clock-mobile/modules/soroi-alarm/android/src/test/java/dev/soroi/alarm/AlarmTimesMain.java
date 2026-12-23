package dev.soroi.alarm;

import java.util.List;
import java.util.Scanner;
import java.util.TimeZone;
import java.util.stream.Stream;

/** Answers `android-times.test.ts`: one line "zone hour minute days plannedDay now" in, one ring time out. */
public final class AlarmTimesMain {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    while (in.hasNext()) {
      TimeZone zone = TimeZone.getTimeZone(in.next());
      int hour = in.nextInt();
      int minute = in.nextInt();
      List<Integer> days =
          Stream.of(in.next().split(",")).map(Integer::valueOf).filter(day -> day > 0).toList();
      System.out.println(AlarmTimes.again(hour, minute, days, in.nextInt(), in.nextLong(), zone));
    }
  }
}
