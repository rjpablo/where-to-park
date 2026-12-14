# Google Play store listing copy (PAD-14)

> 🟧 **Parkaboo rename (Dec 15):** the app is now Parkaboo (tagline "Find parking fast"); copy below still says Where To Park where it was written before the rename. Website / privacy policy URLs can move to https://parkaboo.expo.app and https://parkaboo.expo.app/privacy. See [parkaboo-rename.md](./parkaboo-rename.md).

Suggested copy for the Google Play listing of **Where To Park** (`com.thebadcompany.wheretopark`, developer The Bad Company), to improve Play search ranking. The name stays **Where To Park** (rj, 9 Dec 2026: not renaming to Parkaboo). Nothing here changes the app, the version, or builds.

The copy only mentions features the app has today (see [implemented.md](./implemented.md) and [feature-status.md](./feature-status.md)). It leaves out things that are planned but not built: in-app payments or checkout, in-app turn-by-turn navigation, iOS, and a Filipino language.

## Current listing (read from Play, PH storefront, 9 Dec 2026)

- **Title:** Where To Park
- **Short description:** Find parking near you. Live spots, rates, and directions in any city
- **Full description:**

Where To Park shows you which lots and driveways have space before you start circling. Search the map, see how many spots are open, check the rate in pesos, and get directions.

Built for drivers and parking space owners. You can search without an account.

Find a spot

Search around your location or any place on the map.
See live availability on map pins and in the results list. Counts update as vehicles check in and leave.
Filter by vehicle (car, SUV, van, motorcycle, or truck), rate type, and distance.
Sort by nearest, price, rating, drive time, or open spots.
Open a listing for photos, rules, rates, reviews, and how many people are viewing it now.
See distance and an estimated drive time, then navigate with Google Maps, Waze, or your phone's default maps app.
Save your vehicles and keep favorite listings as shortcuts.
Message the lot

Chat with the operator from a listing.
Read reviews and write your own, including photos.
For parking operators List a commercial lot or a vacant driveway. Set the pin, photos, areas, and rates (hourly, daily, first hours then hourly, or monthly). Staff can check vehicles in, track sessions, record payments, add fees, and keep the spot count in step with who is parked.

Where To Park is in English. Prices are shown in Philippine pesos.

The listing shows 10+ downloads.

**Why it does not show for "where to park":** `wheretopark` and the quoted `"Where To Park"` find it, but plain `where to park` and `where to park app` do not. Those searches return larger parking apps and parking games first. Play ranks search results by text match (title counts most, then short description, then full description) and by popularity signals: installs, how often people install after a search, ratings and reviews, and retention. A new app with few installs ranks low for a common phrase even when the words match. The title is currently just the brand, so adding a search phrase to it is the cheapest text change.

## Title (max 30 characters)

| | Title | Characters |
|---|---|---|
| **Main pick** | Where To Park: Find Parking | 27 |
| Alternate | Where To Park: Parking Near Me | 30 |
| Alternate | Where To Park: Reserve Parking | 30 |

The main pick keeps the brand first and adds the most common search phrase, "find parking".

## Short description (max 80 characters)

| | Short description | Characters |
|---|---|---|
| **Main pick** | Find parking near you: live spots, rates, reservations and EV charging. | 71 |
| Alternate | Find parking near me with live spots, rates in pesos and directions. | 68 |
| Alternate | Find and reserve parking. Rent out your parking space. EV charging filter. | 74 |

## Full description (max 4000 characters)

Main pick (2202 characters):

```
Find parking before you start circling. Where To Park shows you which lots and driveways near you have space, how many spots are open, and the parking rates in pesos, then helps you get there.

Built for drivers who want to find parking near them, and for owners who want to rent out a parking space. You can search without an account.

FIND PARKING
- Search the map around your location or any place you choose.
- See live availability on map pins and in the results list. Counts update as vehicles check in and leave, so you know if a parking slot is free before you arrive.
- Filter by vehicle (car, SUV, van, motorcycle, or truck), rate type, distance, free parking, and EV charging.
- Sort by nearest, price, rating, drive time, or open spots.
- Open a listing for photos, rules, rates, reviews, and how many people are viewing it now.
- See the distance and an estimated drive time, then get directions with Google Maps, Waze, or your phone's default maps app.
- Save your vehicles and keep favorite listings as shortcuts.

RESERVE A PARKING SPACE
- Where the owner allows reservation requests, send a request for a future start and end time and see the price breakdown before you submit.
- Follow your reservation under Sessions, edit it while it is waiting, or cancel it.
- Message the parking operator in the listing chat to ask about your stay.

REVIEWS AND CHAT
- Read reviews from other drivers and write your own, including photos.
- Signed-in drivers can chat with the operator from a listing.

FOR PARKING SPACE OWNERS
- List Your Space: add a commercial lot or a vacant driveway, set the map pin, add photos and rules, and mark whether it has EV chargers.
- Set parking rates as hourly, daily, first hours then hourly, or monthly, and divide a listing into areas with their own spot counts.
- Choose whether drivers can send reservation requests, and add a note for drivers, such as how to pay.
- Invite staff. Staff can check vehicles in, track sessions, record payments, add extra fees, and keep the available spot count in step with who is parked.

Where To Park is in English and is made for drivers and parking space owners in the Philippines. Prices are shown in Philippine pesos.
```

Keyword phrases worked in naturally: find parking, parking near me, parking slot / parking space, parking rates, reserve a parking space, rent out a parking space, EV charging, live availability, directions. Each appears once or twice. Avoid adding a keyword list at the end or repeating city names; Play treats that as keyword stuffing and can penalize it.

City names (Manila, Cebu, Davao and so on) are left out on purpose. The app does not have city-specific features, and listing cities where there may be no listings would mislead drivers.

## Play Console checklist (ranking helpers)

These are listing and Console settings. None of them are app changes.

1. **Category:** set the app category to **Maps & Navigation** (Grow › Store presence › Store settings). Check it is not set to a game or tools category.
2. **Tags:** in the same Store settings page, pick up to 5 tags from Play's list that fit, such as navigation or maps tags if they are offered. Tags help Play group the app with similar searches.
3. **Countries/regions:** in Production › Countries/regions, make sure the **Philippines** is included (and any other country you want). An app not distributed in a country cannot appear in its search.
4. **Language:** keep the listing in English. Play has no separate Philippine English listing. A Filipino translation is not worth adding yet, because the app itself is English only.
5. **Graphics:** upload a **feature graphic** (1024 × 500) and phone screenshots with short captions on the images, for example "See open spots on the map", "Check parking rates in pesos", "Reserve a parking space", "Filter for EV charging", "List your parking space". Use real screens from the app.
6. **Ratings and reviews:** ask early users, testers and parking owners who use the app to rate it and leave a review. Reply to reviews in Play Console. Ratings and review volume are ranking and conversion signals.
7. **Promo links:** share the listing link `https://play.google.com/store/apps/details?id=com.thebadcompany.wheretopark` in your own channels (social posts, messages to parking owners). Add a Play campaign parameter if you want to see which channel brings installs (`&referrer=utm_source%3D...`).
8. **Store listing experiments:** Play Console can A/B test the title, short description, full description and graphics (Store listing experiments). Try the main title against an alternate once there is some traffic.

**Suggestion only (not built):** an in-app review prompt using the Google Play In-App Review API, shown after a good moment such as a finished parking session, can raise the number of ratings. It needs a native module, so it would need a new Android build. Not added.

## Where to paste

Play Console › Grow users › Store presence › Main store listing: App name (title), Short description, Full description, graphics. Changes go through Google's review before they appear.
