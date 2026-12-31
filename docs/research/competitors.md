# Competitor review: recording a parked car

Date: 2026-12-31. Sources are vendor pages, store listings and help centres. No third-party application was installed,
so their action counts are estimates from descriptions. Our counts come from the code and the browser test, not from a
physical phone. The search was not exhaustive and did not cover Japan or Korea.

## Conclusions

- No service was found that combines a yard map, marks by residents, blocked-car notices and photos for an ordinary yard.
- The easiest services ask the driver for nothing: a camera or the car's Bluetooth records the event.
- Manual services work with one to three actions because the values are already chosen.
- Our form is short (two taps). The friction is before the map (sign-in, landing page, finding the yard) and in choosing
  a small space or placing a car by hand.

## Our flow before release R1

| Situation | Actions |
|---|---|
| Yard page open, spaces exist | 2: space, park |
| Home page, signed in | 3: yards, space, park |
| A week after sign-in | about 5 and typing email and password; the session is not extended by use |
| By hand | 4 plus turns of 15° (six turns for 90°) |
| Leave | 1 |

## Services

| Service | For whom and what it does | How a car is recorded | Driver actions | Price |
|---|---|---|---|---|
| [ParkLiveMap](https://parklivemap.com/en) | Parking operators: live layout, blocked cars, moving advice, search | From a parking system | None described | Quote |
| [ParkFlow](https://www.getparkflow.app/solutions/hoa-parking) | HOA: car registry, guest passes, map from a plan, plate checks | Registration, no "parked" step found | Not described | $0–499 a month |
| [Parkalot](https://parkalot.io/faq/) | Offices and housing: booking, waiting list, guests, reports | Booking, optional check-in | Swipe or tap to reserve or release | $49–199 a month |
| [Wayleadr](https://wayleadr.com/mobile-app/) | Booking, guests, gates, analytics | Booking, plate, optional check-in | "A few taps"; release and check-in one | Quote |
| [Parkable](https://parkable.com/how-tos/how-to-reserve-a-park) | Company car parks: booking, allocation, gates | Booking or start parking | Reserve and confirm after finding the car park | Not checked |
| [Gravum](https://gravum.com/modules/parking/) | Ukrainian housing: plate camera, barrier, guests, log | Camera | None | Quote |
| [Parquery](https://parquery.com/smart-parking-technology-comparison/) | Occupancy from ordinary cameras, plate blurring | Camera and model | None | Not stated |
| [EasyPark](https://www.easypark.com/en-fr/help/parking-app/starting-extending-and-stopping-a-parking-how-to-start-a-parking-session--21347530033052) | Paid city parking | By hand | Area, duration, continue, start: about 4 | Parking fee |
| [PayByPhone](https://support.paybyphone.co.uk/hc/en-us/articles/115001277209-Parking-Step-by-Step-Guide-All-Platforms) | Paid city parking with recent places | By hand | Park, recent place, pay: about 3 | Parking fee |
| [Apple Maps](https://support.apple.com/en-us/101587) | Remembers the parked car; reviews say not at home or work | Bluetooth or CarPlay | None | Free |
| [Google Maps](https://support.google.com/maps/answer/7257797) | Remembers the parked car | Bluetooth, motion or by hand | None, or 2 | Free |
| [Yuh Blockin](https://play.google.com/store/apps/details?id=com.yuhblockin.v1), [Pomeri.me](https://play.google.com/store/apps/details?id=me.pomerime.app) | Anonymous notice to the owner of a plate | No parking record | Plate and send | Pomeri.me free |
| [QrMyCar](https://www.qrmycar.in/), [Parkping](https://play.google.com/store/apps/details?id=com.givni.parkping) | QR sticker: message or masked call | No parking record | Scan and message | QrMyCar ₹499 once |
| [Parking-Bot](https://github.com/Hov1122/Parking-Bot) | Telegram bot for an office lot | By hand in the chat | About 1–2 | Open source |

## Compared with us

| Function | Us | Stronger elsewhere |
|---|---|---|
| Map of any yard shape, editor, 3D | Yes | None found for an ordinary yard |
| Unknown car, ageing marks, confirmation | Yes | None found |
| Contact between neighbours | Phone by consent | QR services never show the number |
| Blocked-car notices, live updates | Planned | Yuh Blockin, ParkLiveMap |
| Guests, departure time, booking | No | ParkFlow, Parkalot; booking does not suit free parking |
| Camera and plate recognition | Planned | Gravum, Parquery |
| Quick start and staying signed in | Weak | Native apps: icon, long sessions, widgets |

## What we take

- A suggested place and car, one action to confirm, an undo (release R1).
- Home screen icon and a long session (release R1).
- Occupancy from photos, confirmed by a person (release R3).
- Short counts in a group chat (release R4).
- Later: blocked-car notices, QR or NFC marks in the yard, automatic recording from the car's Bluetooth.

## Technical limits to verify before relying on them

- iOS web apps lack [manifest shortcuts](https://web-platform-dx.github.io/web-features-explorer/features/app-shortcuts)
  and [notification action buttons](https://openpwa.net/news/pwas-on-iphone-what-works-and-what-does-not-october-2026/).
- Whether an iOS Shortcuts automation runs on Bluetooth disconnect without asking is
  [unclear in the documentation](https://support.apple.com/guide/shortcuts/apde31e9638b/ios).
- Ultralytics YOLO is AGPL-3.0. Compare with RF-DETR (reported as Apache-2.0) and check the licence of the exact weights.
