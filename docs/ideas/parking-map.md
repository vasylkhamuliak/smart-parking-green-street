# Yard parking map: idea and decisions

The original product idea and the decisions behind it. The [roadmap](../roadmap.html) shows what is built.
This is a standalone project with its own repository and database.

## Idea

A resident opens a map of the yard in 2D or 3D and sees what is free, what is taken, which car blocks them, how to reach
its owner and how to drive out. Adding a yard needs no programming: someone draws its shape on a canvas and the system
builds the rest.

## Decisions

- **Parking is free for all.** Spaces do not belong to people. Everyone parks where there is room.
- **Occupancy also comes from photos and video.** Python recognizes which spaces are taken and where cars stand, and
  analytics are counted per space. Spaces are therefore stored in the plan and keep their IDs.
- **This is a learning project.** Possible users are neighbours, at no cost. A paid product is not planned.
- **The yard editor comes first**, because every later feature needs a yard to work with.
- **Stack:** TypeScript, NestJS, Next.js and Three.js, with recognition in a separate Python service.
- **Two languages:** Ukrainian and English. Text lives in message files, so new screens support both languages
  from the start. Telegram messages will follow the same rule.
- **Two themes:** light and dark, with a switch in the interface. New screens support both.
- **Local first:** every feature is built and checked on one computer. A Telegram group bot may come before
  the move to a server. Notices appear inside the application until then, so an owner sees them only when it is open.
- **Security:** every stage from 00.6 ends with a [security check](../ai/security.md).
- **Embedding** into other sites through an iframe or the API may come later.

## What free parking implies

- A car has no permanent space. The system stores a parking session: which car, where, since when and who reported it.
- A car may stand outside the markings, for example in the middle of a driveway. A session therefore keeps a position:
  `x`, `y` and heading. When the car covers a space of the plan, the session names that space too.
- Without cameras the map depends on people, and people forget to clear their marks. Every mark shows its age and
  eventually becomes "unknown" instead of staying "taken" forever.
- "I parked" and "I left" must take one tap, or the map goes stale quickly.

## Main scenarios

1. **Find a space:** open the map and see what is free.
2. **Park:** tap a space or place the car freely, choose the car and optionally give a departure time.
3. **I am blocked:** the system shows which cars are in the way and offers to notify their owners.
4. **Drive out:** a dashed line shows the simplest way out, or which cars have to move first.
5. **Unknown car:** anyone can mark a space as taken without details about the owner.

## Architecture

**A yard is described by data, not code.**

- **Yard layout:** boundary, driveways, entrances and exits, obstacles, spaces. Everything is in metres. Layouts have
  versions because markings change.
- **Yard state:** parking sessions with a source (`person`, `photo`, `camera`) and a confidence. Stored apart from the layout.
- **TypeScript geometry package:** intersections, distances, blocking and paths, shared by the browser and the server.
- **2D (SVG) and 3D (Three.js):** two views of the same layout.
- **NestJS:** accounts, yards, permissions, API and WebSocket updates.
- **Python:** receives a frame, returns car positions and confidence. The rest of the system works without it.
- **Many yards:** all data carries a yard ID and access is checked for each yard.

## Yard generator

The boundary is a list of vertices in metres, separate from entrances, obstacles, parking zones and current car positions.
Concave shapes and any number of vertices are supported.

After a draft is saved, the system will check the boundary, recalculate the area, suggest an arrangement and show how the
number of spaces changed. Driveways, entrances, walkways and obstacles are excluded. The full outline of every space,
overlaps and room for manoeuvre are checked. Doubtful spaces are shown separately.

A confirmed arrangement defines capacity. The number of parked cars and the current state of zones are counted separately.
Conflicts with active sessions and manual changes are shown before publishing, and the previous version can be restored.

### Order of work

1. Draw the boundary and enter side lengths. A plan or a top-down photo with one known size can serve as a backdrop.
2. Mark entrances, exits and obstacles such as trees, poles, doorways and bins.
3. Set the space size and angle: parallel, 45° or 90°. Start from 2.5 × 5.0 m and check the current building code.
4. The system suggests spaces and driveways, checks overlaps and shows the count.
5. A person moves, deletes or adds spaces and publishes the layout.

Drawing rows by hand comes first and automatic arrangement later. The suggestion is a convenience. It does not replace
a design that meets safety and fire access requirements.

## Resolved questions

| Question | Decision |
| --- | --- |
| Yards without physical markings | Draw virtual dash-dotted lines, later also over 3D and photos |
| Yard size for the pilot | About 15-20 cars |
| When a mark becomes "unknown" | After 12 hours without confirmation, adjusted after the pilot |
| How to notify an owner | Inside the application first. A Telegram bot is the last stage, and a group can then receive an hourly summary of free spaces |
| Hosting | Local until all features work, then the whole application on AWS with a cost limit and an exit plan. The domain and DNS stay at the current registrar. See [decision 0006](../architecture/decisions/0006-hosting.md) |

## What to measure in a yard

- Every side and two diagonals, to reconstruct the shape.
- The width of driveways, entrances and exits.
- The length, width and angle of each row of spaces, if marked.
- The position of trees, poles, kerbs, doorways and gates.
- Places where cars usually block each other.
- Several photos from one point: empty, full and in the evening. Four landmarks must be visible both in the photo and on the plan.

## Privacy

- Phone numbers are not public. A "Notify" button sends a message. A number is revealed only with the owner's consent and
  only to residents of the same yard.
- Parking history shows when someone is away from home. Old records are deleted and other people's history is not shown.
- Unknown license plates are kept no longer than needed.
- Frames are deleted after recognition. Cameras need the consent of co-owners and a legal check.
- The public repository contains fictional yards only: no address, real layout, photos or plates.

## Hard parts

- **Driving out** needs path planning with manoeuvres, such as Hybrid A*. Accuracy depends on measurements, so the result
  is only a hint for the driver.
- **Photos:** whether a space is taken is easier to detect than the exact position and model of a car. Near rows hide far ones.
- **Model license:** Ultralytics YOLO is AGPL-3.0. A closed project needs a paid license or a different model.

## Similar services

A wider review from 31 December 2026 is in [competitors](../research/competitors.md). ParkLiveMap is a tool for parking
operators, not for residents.

Reviewed on 24 December 2026, mostly from vendor pages. No service was found that combines everything above for an ordinary yard.
The search did not cover Japan or Korea.

| Service | What to borrow |
| --- | --- |
| [ParkLiveMap](https://parklivemap.com/en) | Live map, finding blocked cars, advice on what to move. The closest match |
| [ParkFlow](https://www.getparkflow.app/solutions/hoa-parking) | Draft map from an uploaded plan, guests |
| [Reliant SpaceIQ](https://www.reliantparking.com/introducing-parkingiq-reliant-parkings-smartmap-feature-for-modern-parking-control/) | Residents choose a free space on the map |
| [Parquery](https://parquery.com/smart-parking-technology-comparison/) | Occupancy from ordinary photos, plate anonymisation |
| [ParkingDetection](https://www.parkingdetection.com/frequently-asked-questions/) | Occupancy and plates as separate features |
| [QrMyCar](https://www.qrmycar.in/) | Contacting an owner without showing a phone number |
| [Gravum](https://gravum.com/modules/parking/) | A Ukrainian example: plates, barrier, guests |
| [AutoTURN Online](https://autoturnonline.com/) | Checking turning paths |

Open source: [cv-parking-occupancy-map](https://github.com/jiajiehsu/cv-parking-occupancy-map) (AGPL-3.0, photo to 2D map),
[fast-alpr](https://github.com/ankandrew/fast-alpr) (MIT, license plates).
