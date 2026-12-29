# Shared yard for design comparisons

This is a fictional scene. Coordinates are in meters from the northwest corner, with x increasing
rightward and y downward. Every design shows the same location, scale, time of 18:00 and selected
zone B. Do not draw letters or lines on the asphalt. Identifiers are for tests.

- The yard is 48 × 32 m. A building follows the northern boundary up to y=6, with entrances at x=12 and 36.
  The only vehicle entrance is on the east between y=13 and 20. A tree is at (5,16), a flower bed at (39,27).
- Two conceptual rows have centers at y=10 and 23. Each has 10 zones at x=6+4i, for i from 0 to 9.
  Cars are 1.8 × 4.4 m, with their long axis along y and angles alternating between −6°, 0° and 4°.
  These dimensions guide the drawing.
- In the northern row, zone A at x=10 is free, confirmed at 17:55. Zone B at x=34 has an expired
  parking observation, so its current status is unknown. Cars occupy the other eight zones.
- In the southern row, zone C at x=10 has no observations. Zone D at x=34 has an expired
  confirmation of a free space. The other eight zones are occupied, including one car with no known owner.
  All current parking observations were confirmed at 17:40.

## Sequence

1. Initially show 16 occupied zones, 1 confirmed free zone and 3 unknown zones.
   Open B, then A. Check whether the difference and timestamps are clear without twenty permanent labels.
2. Select A with one saved car. Starting a parking session results in 17 occupied zones and 0 confirmed
   free zones. Three unknown zones remain. A message claiming the yard is full would be incorrect.
3. Simulate a failed departure action. Keep the last confirmed state and offer a retry.
   After a successful retry, end the parking session exactly once. Compare the state with the server response or its mock.
4. As a separate scenario for a later stage, place a car across the area in front of A, centered at (10,13.8)
   and rotated 90°. Check whether the obstruction is understandable, including when the owner is unknown.
   This is a demonstration. Any claim about maneuver feasibility requires a geometric check.
