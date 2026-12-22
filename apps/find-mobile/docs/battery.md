# Battery: design and test plan

KAA-113 asks for clearly less battery use than Google Maps location sharing. This file says how Find saves battery and how to measure it against Google over a day.

## Where the battery goes

Location sharing costs battery in four places: the radio that finds the position (GPS costs most, Wi-Fi scans less, cell almost nothing), CPU wake-ups, network uploads, and a process that stays alive. Find cuts each one.

| Cost                  | Find                                                                                                                                            | Why it is cheap                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| GPS                   | Only for a ping: a viewer opened the map and the fix on the server is older than 2 minutes. At most one ping per 2 minutes.                     | A still phone with nobody looking never turns on GPS.                                                                  |
| Position while moving | iOS: a geofence chain, one Wi-Fi fix per fence exit. Android: Balanced priority (Wi-Fi and cell), 5 min / 100 m filter.                         | iOS watches fences with cell and Wi-Fi changes it makes anyway. Android's fused provider shares fixes with other apps. |
| Wake-ups              | iOS: one per fence exit. Fences grow with speed: 150 m walking, about 1.5 km by car. Android: one per batch (15 min and 300 m).                 | No timer. A still phone wakes zero times.                                                                              |
| Uploads               | Only after a real move (further than the fix error and 50 m), plus pings. Failed uploads wait and go together.                                  | One small HTTPS request per move, not per fix.                                                                         |
| Live process          | iOS: none, the system starts the app for a fence exit. Android: a foreground service (needed, since a killed app does not wake for a geofence). |                                                                                                                        |

Motion and Fitness (`getMotionActivityAsync`) is read once per fence exit on iOS, to pick the next fence size. It runs on the motion coprocessor.

Not done yet, and the next steps if the test shows they matter:

- Android: geofences plus Activity Recognition transitions in a small native module, so the foreground service can stop while the phone is still.
- iOS: `startMonitoringSignificantLocationChanges` as a second wake-up source. expo-location does not offer it; it needs a small native module.
- Visits (iOS `CLVisit`) to send "arrived" and "left" without fixes in between.

## Test plan: Find against Google Maps location sharing

### Setup

- One sharing phone per platform: an Android phone (Pixel or Samsung) and an iPhone. One second phone as the viewer.
- Same SIM, same apps, same settings on all test days. Google Maps stays installed on Find days too. Google Timeline (Location History) has the same setting on all days.
- Both sharing apps share with the same viewer account.
- Battery health and temperature: note them at the start. Do not test on a day with a long navigation drive.

### Days

Alternate A and B for at least 6 days (A, B, A, B, A, B), so weather, signal and routine even out.

- Day A: Google Maps location sharing on, Find sharing off.
- Day B: Find sharing on, Google Maps location sharing off.

Same routine every day as far as possible: home, commute, work, an evening walk. Write down the screen-on time at the end of each day (Android: Settings, Battery; iOS: Settings, Battery).

The viewer opens the map at fixed times on both kinds of day: 08:00, 10:00, 12:00, 14:00, 16:00, 18:00, 20:00, for 2 minutes each. This makes Google and Find do their on-demand work the same number of times. Each time, note how old the shown location is when the map opens and 30 seconds later.

### Android measurement

1. Charge to 100% at 07:00 and unplug.
2. `adb shell dumpsys batterystats --reset`
3. At 23:00: `adb bugreport day-A1.zip` (or `day-B1.zip`), and `adb shell dumpsys batterystats --charged > day-A1.txt`.
4. Open the bug report in Battery Historian. Read:
   - total battery drop (%) and screen-on time,
   - GPS on-time per app (`GPS` row) and the number of wake-ups (`Wakelocks`, `Kernel wakesources`),
   - estimated mAh for `dev.soroi.find`, `com.google.android.gms` (Google location sharing runs inside Play services) and `com.google.android.apps.maps`.
5. `adb shell dumpsys location` during the day shows each app's location requests with priority and interval. Save one on each kind of day.

### iOS measurement

1. Charge to 100% at 07:00 and unplug.
2. At 23:00 read Settings, Battery, "Last 24 hours": total drop, per-app share and background activity for Find and Google Maps.
3. For detail, take a sysdiagnose at 23:00 (volume buttons and side button for 1 s). Its `powerlog` file has location and wake-up times per app.

### In the app

Settings, Battery log shows per day: wake-ups, Wi-Fi/cell fixes, GPS fixes, uploads and pings. Compare them with the Historian rows to see which part costs what.

### Result

Make a table per platform: day, condition, total drop %, screen-on time, drop per screen-off hour, app mAh (Android), GPS minutes, wake-ups, viewer freshness at each check.

Find passes when, on the same phone:

- the drop per screen-off hour on B days is clearly lower than on A days (target: at least 30% less of the share-attributed drain, and at least 3 percentage points less over the day), and
- the viewer sees a location at most 2 minutes old within 30 seconds of opening the map in at least 6 of 7 checks a day (needs the push setup).
