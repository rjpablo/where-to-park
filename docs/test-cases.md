# Test cases

**As of 13 Dec 2026.** Checks for the behavior in [implemented.md](implemented.md). Each case is something a person can try. Where the rule is pure logic, the named unit test must agree with the case. Run it with:

```bash
node --experimental-strip-types --test path/to/file.test.ts
```

Money is Philippine pesos. Listing times and rate days use Asia/Manila.

## Sidebar and navigation

**NAV-01.** Open Find Parking as a guest and open the sidebar. **Expect:** Sign in, List your parking space, and Contact Us. No My listings, Sessions and Reservations, or admin items.
Unit: `src/lib/sidebar.test.ts`

**NAV-02.** Open the sidebar while signed in, with no listing and no staff membership. **Expect:** My profile, Messages, Notifications, Sessions and Reservations, List your parking space, Saved vehicles, and Contact Us. My listings is absent.

**NAV-03.** Open the sidebar as an owner, manager, or staff member. **Expect:** My listings is shown instead of List your parking space. Staff see Sessions and Reservations above My listings. An owner or a manager sees My listings, then Sessions and Reservations, then Reports. Staff do not see Reports.
Unit: `src/lib/sidebar.test.ts`

**NAV-04.** Open the sidebar as an admin. **Expect:** Verify listings, Moderation queue, Contact messages, Push notifications, and System settings. A pending count shows on the row that has one, and the red attention dot follows `get_sidebar_counts`. A trigger turned off in the database does not light the dot.
Unit: `src/lib/sidebar.test.ts`

**NAV-05.** Open a child screen from a link while the history stack is empty, then press Back. **Expect:** Back is shown and goes to that screen's parent, one level at a time, down to Find Parking. It does not leave the app.
Unit: `src/lib/backFallback.test.ts`, `src/lib/backToExit.test.ts`

**NAV-06.** On Find Parking, with nothing to go back to, try to raise the results sheet past Normal, then press the Android hardware back button. **Expect:** the sheet stops at Normal. Maximized is turned off. Hardware back uses "Press back again to close the app" and leaves the sheet at Normal.
Unit: `src/lib/backToExit.test.ts`

**NAV-07.** On Find Parking, with the sheet already minimized and nothing to go back to, press hardware back, then press it again within 2 seconds. **Expect:** the first press shows "Press back again to close the app". The second press closes the app. A second press after more than 2 seconds warns again instead of closing.

**NAV-08.** Repeat NAV-07 with the sheet at Normal. **Expect:** the same press-again-to-close prompt. The sheet is not minimized first.

**NAV-09.** From a listing opened on top of Find Parking, press hardware back. **Expect:** the app returns to Find Parking. The exit prompt does not appear.

**NAV-10.** On a phone with a build that includes the host list, open the public site (the first host in `web-host.json`), a search link, or a listing link from another app. **Expect:** the app opens on that page. Typing the address in Chrome can offer Open in the app. With no app installed, the page stays in the browser. Google sign-in that returns to the website's `/oauth-callback` stays in the browser. A second host in `web-host.json` opens the app the same way.

**NAV-11.** As a guest, choose List your parking space. **Expect:** sign-in opens and says to sign in or create an account to list a parking space. The screen still offers creating an account. After sign-in, listing setup opens when the email is already verified (Google counts). Otherwise Verify email opens. A signed-in driver with a verified email still goes straight to listing setup.
Unit: `src/lib/sidebar.test.ts`
Unit: `src/lib/appLinks.test.ts`

**NAV-12.** On an Android phone, open the public site in the browser on a page the app claims (home, a search link, or a listing) when the browser stays on the page. **Expect:** a prompt says Open in the app. It is not shown on iPhone, iPad, or a desktop browser, and not on the website's `/oauth-callback`. Open opens that page in the installed app. With the app not installed, the same choice opens the Play Store listing. Dismissing it hides the prompt for the rest of that browser tab.
Unit: `src/lib/openInApp.test.ts`

**NAV-13.** Tap Navigate on a result or on Listing details, leave the app, then open Parkaboo again. **Expect:** a prompt asks once "Did you get a spot at {listing name}?" with Yes, It was full, and I didn't go. Closing it, or opening the app again, does not ask again until another Navigate. Yes and It was full are saved with the signed-in user or the guest device, the listing, the time, and the answer, and that listing's last-updated time becomes the current time. I didn't go is left unsaved and leaves the last-updated time as it was. Every answer is logged as one Spot check activity, and the metadata holds Yes, It was full, or I didn't go. The Play Store prompt stays hidden for It was full and for I didn't go. On Android, a native ad sits above the choices. It takes no space until it loads, and a failed load leaves no gap. On the website, an active custom Native ad sits in that same slot. Admins do not see either ad. An ordinary open, with no Navigate before it, does not ask.
Unit: `src/lib/spotCheck.test.ts`, `src/lib/activity.test.ts`, `src/lib/ads.test.ts`

**NAV-14.** On Android, answer Yes the first time the spot question appears. **Expect:** a prompt titled "Yey! Aren't we awesome? 😁" asks them to leave a rating and a review, and to tap a star to rate it on the Play Store. Five stars are shown. Tapping any star opens the Play Store listing, and the prompt does not return. Remind me later closes it. Another Yes does not ask again until 1 day has passed. Coming back from Navigate without a Yes does not ask. The website skips this prompt.
Unit: `src/lib/rateApp.test.ts`

## Finding parking

**SEARCH-01.** Open Find Parking with location allowed and a saved vehicle, then with no saved vehicle. **Expect:** before any search, the sheet is minimized and says to search for a location or move the map and select "Search this area". With a vehicle, the first search is around the device location. The map shows those listing pins and the sheet lists the same results. The sheet opens Minimized. Tapping a row opens Listing details. With no saved vehicle, no search runs until one is saved, and that search uses the device location.
Unit: `src/lib/userLocation.test.ts`

**SEARCH-02.** Drag the sheet handle, and tap the handle. **Expect:** drag moves between Minimized and Normal and stops at Normal. Normal covers 58.5% of the search screen. Maximized is turned off. Dragging the handle still moves the sheet after the results list has been scrolled. At Normal the list scrolls, and dragging the list does not move the sheet. A tap cycles Minimized, then Normal, then Minimized. Minimized shows a double up arrow and the text "more details" in place of the drag bar. Normal keeps the bar.
Unit: `src/lib/sheetLayout.test.ts`

**SEARCH-03.** Search an area while the map is zoomed in far enough that a listing inside the search limit is outside the visible map. **Expect:** the slider moves to the visible area and that listing is hidden. The camera stays. A pin that is inside the slider but still off the screen because of the sheet is brought on by zooming out. The centre cursor stays the search point.
Unit: `src/components/map/camera.test.ts` (`zoomOutToFit`)

**SEARCH-04.** Search an area while every result pin is already on screen and the map is within the search limit. **Expect:** the camera does not move and does not zoom in.

**SEARCH-05.** After a search, change a filter or the sort, and wait for a live availability update. **Expect:** the pins and the list update. The camera and the sheet position stay put.
Unit: `src/lib/liveAvailability.test.ts`

**SEARCH-06.** Pan or zoom the map while Refresh when the map moves is off. **Expect:** Search this area appears. Tapping it searches the map centre out to the configured maximum (50 km unless an admin changed it) and minimizes the sheet. When the visible map is smaller than that maximum, the slider moves to the farthest visible corner, rounded up, and results farther than the slider are hidden. A wider map leaves the slider at the maximum, zooms in so the farthest visible corner is that maximum, and shows a toast that the search was limited to that distance.

**SEARCH-33.** Turn on Refresh when the map moves in System Settings, then pan or zoom Find Parking until the map settles. **Expect:** there is no Search this area button and no distance slider. A move that shows ground outside the last search runs a new search of the visible map and minimizes the sheet. Focusing a result from its row does not run that search, and the list stays as it is. A move that stays inside the previous search area does not search again while that search is newer than the saved time, 5 minutes unless changed. A move after that time searches again even when the map stays inside the last search. The list and the pins show only listings inside the visible map, including after a move that stays inside the last search. The read-only filter summary leaves the distance out. The map stays at the position and zoom that move left it at. The search radius limit is not applied, the map is not zoomed in to that limit, and the limit notice is not shown. Turning the setting off restores SEARCH-06 and the distance slider.
Unit: `src/lib/searchOnMove.test.ts`, `src/lib/distance.test.ts`

**SEARCH-07.** Pick a place in the search box, including a recent place. **Expect:** the keyboard closes, the results sheet minimizes, and the map centres on that place with its farthest corner 1.5 km out. The search covers that 1.5 km and no more. A smaller configured search limit wins. The map stays at that view. Search this area is not required. ◎ recenters on the device location at zoom 15 and offers Search this area without searching. Denying location permission shows a short message and does not search another city. Tapping ◎ again when access is denied shows an alert titled Location access is denied. Open settings opens the app settings where location can be turned on. Not now leaves the map as it is. A place search still moves the map and searches that place.
Unit: `src/lib/placeSearch.test.ts`, `src/lib/distance.test.ts`, `src/lib/userLocation.test.ts`, `src/lib/geocoding/photonParse.test.ts`, `src/lib/searchLink.test.ts`

**SEARCH-30.** Type in the location search. **Expect:** before the field is focused it is a circle showing only the search icon. Tapping that circle focuses the field and opens the full box. The field stays focused for the whole query. It loses focus when a suggestion is picked, when the keyboard is closed, or when the map or another control outside the field is tapped, and it shrinks back to the circle. The suggestions cover Search this area without moving it. The results sheet covers the suggestions. A suggestion that is still visible can be picked. The pin picker's search stays the full box.

**SEARCH-29.** 🟧 Pick 4 different places from the location search suggestions, clear the field, and tap it while it is empty. **Expect:** exactly 3 recent places below the field, newest first (the first pick is gone), each with a clock icon. Tapping one works like picking that suggestion and moves it to the top. Typing hides them and the normal suggestions take over. They stay after a reload. The same list shows in the pin picker's address search (List your parking space, Edit listing). With no history, nothing shows. 🟧 After picking a place, tap the **X** in the field. **Expect:** the field is empty and still focused, and the recent places show right away; typing then goes into the field, focus stays there while the suggestions load and appear, and the recent places are replaced by the normal suggestions. Choosing a suggestion (normal or recent) takes focus away from the field and closes the keyboard.
Unit: `src/lib/recentPlaceSearches.test.ts`

**SEARCH-08.** Open Find Parking as a guest with no vehicle on this device, again after saving one, and signed in with saved vehicles and with none. **Expect:** the filter row has no Vehicle type choice. The first filter on the results sheet lists the saved vehicles, starts on the current one, and uses white text on a blue background. It stays first. Choosing a rate type, or turning on Reservations allowed, Free parking, EV chargers, or Show Full, moves that filter ahead of the ones still at their default and gives it the same selected style. The closed control shows that vehicle's type icon and name, with no Vehicle label. The search uses that vehicle's type. Edit vehicles, with a pencil icon, at the bottom of the menu opens Saved vehicles. With no saved vehicle, Find Parking does not search, and Enter Vehicle Details stays open: Close, the backdrop, and the device back button do not dismiss it. The form is titled Select your vehicle type. The type choices come first, with no Vehicle type label, and each choice shows its icon. The name is below them and starts as Car 1 for Car. Changing the type updates it, such as Truck 1, until the name is edited. A name already used is skipped. Add plate number reveals an optional plate number. The focused field stays above the keyboard. The form button is Find Parking, and it saves and selects that vehicle. A guest with no vehicle also sees a horizontal divider under Find Parking, with or in the middle of that line, then Sign in to load your saved vehicles. Sign in opens the login page. After sign-in, Find Parking loads that account's vehicles, and the form stays open only when that account has none. A signed-in driver with no vehicle does not see Sign in. A guest's vehicles stay on this device, show on Saved vehicles, and the current one is still selected on the next visit. A signed-in driver's vehicles stay on the account.
Unit: `src/lib/savedVehicles.test.ts`, `src/lib/guestVehicle.test.ts`, `src/lib/searchFilters.test.ts`

**SEARCH-34.** Look at the Find Parking map. **Expect:** the place search field is fully opaque while focused and 0.9 while it is only the search icon. The current-location button is partly see-through, so the map shows through it. Suggestions and Search this area stay solid. The pin picker's search field and location button stay solid.

**SEARCH-09.** Set the rate-type filter, turn on Free parking, and turn Show Full off. **Expect:** Reservations allowed comes after Rate type. EV chargers comes before Free parking. Show Full stays last while it is off. Turning Free parking on moves that chip ahead of the filters still at their default, with white text on a blue background. The vehicle filter stays first. Free parking shows only listings marked free. Full listings are hidden until Show Full is on. A free listing's price reads Free. A listing is full only when every area that takes the vehicle is full.
Unit: `src/lib/searchFilters.test.ts`, `src/lib/areas.test.ts`

**SEARCH-26.** With the sheet at Normal, scroll down the results list, then scroll back up. **Expect:** the list scrolls. Dragging the list does not move the sheet. The filter controls, the distance slider, Sort by, and the note about distance and travel time move with the list. A read-only summary fades in once the bottom of that block passes the bottom of the summary. It wraps onto another line instead of being cut off, and reads: vehicle, rate type, whichever of Reservations allowed, Free parking, EV chargers, and Show Full are on, the distance, and Sort by. Scrolling back brings the controls with the list and the summary fades out. The chosen values stay as they were.
Unit: `src/lib/searchFilters.test.ts`

**SEARCH-10.** Change the sort. **Expect:** distance, price, rating, eta, and open spots. Open spots is labelled in lowercase and is last.
Unit: `src/lib/searchFilters.test.ts`

**SEARCH-11.** Read a result row and its pin. **Expect:** the pin is blue with white text, whether the listing is verified or not. It shows how many spots are free. A listing that does not track free spots shows P. A full listing keeps the grey pin and shows 0. The row shows the name and, when the listing is verified, a blue circle with a white check beside it. The row does not show Unverified. The rate is on the next line. The base rate, such as ₱50/day or ₱50 for 2h, is in a green box, and follow-on rate info, such as then ₱10 per succ. hour, sits on the same line after the box. A price with centavos keeps them. Free spots, distance, and travel time are on the next line. The row also shows the rating, a camera-focus icon with a map pin, and a navigate icon, and does not show the listing address. Drive-time ETAs use OpenRouteService. If routing fails, the row falls back to a straight-line estimate and marks it as an estimate.
Unit: `src/lib/listingEta.test.ts`, `src/lib/availability.test.ts`, `src/lib/areas.test.ts`, `src/components/map/pins.test.ts`, `src/lib/rates.test.ts`, `src/utils/formatters.test.ts`

**SEARCH-27.** Search a place or turn on filters until nothing matches. **Expect:** the list says "No listings found. Update the filters or update the search area." Sort by and the note about distance and travel time are hidden. The filters and the distance slider stay. Loading, a failed search, and a missing location keep their own messages. Before any search, the sheet instead says to search for a location or move the map and select "Search this area".
Unit: `src/lib/searchFilters.test.ts`

**SEARCH-12.** Lower the distance slider and change a filter. **Expect:** the slider maximum stays the configured search limit. Lowering the slider moves the Within label and the thumb with the finger. Farther results stay until the thumb rests on a value for a moment, then they hide, without searching again. Releasing the thumb hides them at once. Changing a filter keeps that distance, clamped under the limit. A new search, including the first search, a chosen place, and Search this area, moves the slider to the visible map when that is smaller than the limit, and to the limit when the map is wider. A shared link still opens at its own distance.
Unit: `src/lib/distance.test.ts`

**SEARCH-13.** Open Find Parking with location denied, blocked, or unavailable. **Expect:** no search runs. The sheet does not list results from another city. Choosing a place still moves the map and searches that place.
Unit: `src/lib/userLocation.test.ts`

**SEARCH-14.** Look at the map with the results sheet minimized. **Expect:** the sheet covers only a sliver of the map's bottom edge. The centre cursor sits in the middle of the map that stays visible.
Unit: `src/lib/sheetLayout.test.ts`

**SEARCH-15.** 🟧 Search an area whose farthest corner is beyond the search limit, and one whose map is inside the limit. **Expect:** both searches use the configured maximum. The slider maximum is that limit. The wider map leaves the slider at the limit and zooms in so the farthest corner is that limit. A toast at the top, the same design as other toasts, on a yellow background below the header, says the search was limited to that distance. It fades after a few seconds and has no close button. The smaller map does not show that toast. The smaller map moves the slider to the visible area, hides results beyond it, and does not zoom in.
Unit: `src/lib/distance.test.ts`

**SEARCH-20.** Open Find Parking with location denied, with location off, and with location allowed but before the first fix (web and Android). **Expect:** the map is always drawn, and nothing is searched until there is a location. While the fix has not arrived, or location is off, or access is denied and no default center is saved, the map is a view of the Philippines. When access is denied or blocked and a default center is saved, the map opens on that place at the usual zoom and still does not search. Denied shows the short location message. When the fix arrives the map opens on it at the usual zoom and searches at the configured maximum, with the slider at the visible map when that is smaller. Panning that view offers Search this area.
Unit: `src/lib/defaultMapCenter.test.ts`

**SEARCH-16.** Run a search, set Car, Hourly, Free parking and sort by price, then tap Share on the results sheet. **Expect:** Android opens the share sheet; the web opens the browser share sheet or shows 'Link copied'. The link is `https://where-to-park.expo.app/search?lat=…&lng=…&place=…&r=…&v=car&rate=hourly&res=0&free=1&ev=0&full=0&sort=price` (🟧 `ev` added).
Unit: `src/lib/searchLink.test.ts`

**SEARCH-17.** Open that link in a browser, and on an Android phone with a build that includes the host list. **Expect:** the same place, distance, filters and sort, and the same results. A signed-in driver with a different default vehicle still gets the link's vehicle. On the web the address bar shows the same full link, and changing a filter (for example Free parking) updates it.
Unit: `src/lib/searchLink.test.ts`

**SEARCH-17c.** 🟧 Search on a Sunday (or weekday) near a listing with separate weekday and weekend rates, and near a listing outside its business hours. **Expect:** the displayed rate matches the current Asia/Manila day/time (e.g. weekend rate on Sunday, overnight fee during overnight hours, matching the selected vehicle type). Closed listings are hidden by default; turning on **Include closed** shows them with a grey **Closed** badge and grey map pin without adding to available spot counts.
Unit: `src/lib/listingHours.test.ts`, `src/lib/searchFilters.test.ts`, `src/lib/rates.test.ts`, `src/lib/areas.test.ts`, `src/lib/availability.test.ts`, `src/lib/searchLink.test.ts`

**SEARCH-17b.** 🟧 Turn on the **⚡ EV chargers** filter chip, then Share. Open a link with `ev=1`, one with `ev=0`, and an old link without `ev`. **Expect:** with the chip on only listings with EV chargers are listed and each card shows ⚡ EV; the share link has `ev=1`; `ev=1` turns the chip on, `ev=0` off, and a link without `ev` leaves it as it was. On the web the address bar updates when the chip changes.

**SEARCH-35.** Turn on **Reservations allowed**, then Share. Open a link with `res=1`, one with `res=0`, and an old link without `res`. **Expect:** the chip sits after Rate type. With the chip on, the map and the list show only listings that allow reservation requests. The camera does not move. The share link has `res=1`. `res=1` turns the chip on, `res=0` off, and a link without `res` leaves it as it was. On the web the address bar updates when the chip changes.
Unit: `src/lib/searchFilters.test.ts`, `src/lib/searchLink.test.ts`

**SEARCH-36.** With an affiliate link saved, as a guest or driver tap a pin or a result card, then tap another pin, card, or Navigate. Repeat Navigate after that, then wait 5 minutes and tap again. Repeat as an admin. **Expect:** the first tap only opens the listing or maps. The next listing tap opens the affiliate link and still opens the listing. A Navigate tap that opens the affiliate link does not open maps. A later Navigate during the 5-minute wait opens maps. After 5 minutes, the next of those taps opens the affiliate link again. Each open raises the System Settings open count and updates the last opened time. An admin never opens the affiliate link.
Unit: `src/lib/affiliateLink.test.ts`

**SEARCH-18.** Open `/search?lat=abc&lng=1`, `/search?v=spaceship&lat=14.55&lng=121.02`, and `wheretopark://search?lat=14.55&lng=121.02`. **Expect:** the first opens Find Parking as usual (device location); the second searches that point with the screen's own vehicle filter; the third opens the app on that search.
Unit: `src/lib/searchLink.test.ts`

**SEARCH-19.** On the web, open a search link with a place and view the page source and the live tags. **Expect:** the served HTML has the site-wide title, description, Open Graph and Twitter tags. Once loaded, the title is 'Parking near <place> | Where To Park', the description names the place, and canonical, og:* and twitter:* tags match, with no duplicate description tag.
Unit: `src/lib/searchLink.test.ts`

**SEARCH-21.** 🟧 Open `https://where-to-park.expo.app/robots.txt` and `/sitemap.xml`. **Expect:** both 200; robots.txt is `text/plain`, allows `/`, disallows the private screens (`/operator`, `/admin`, `/profile`, …) and ends with the `Sitemap:` line; sitemap.xml is valid XML with the home page, every place in `seo/popular-places.json`, and each city with published listings not already covered, each with a `<lastmod>` and `&amp;` between parameters.
Unit: `src/lib/sitemap.test.ts`

**SEARCH-22.** 🟧 Open a sitemap link (for example Makati CBD) in a browser and inspect `<link rel="canonical">`. **Expect:** exactly the sitemap URL (same coordinates, place, no filters); the title is 'Parking near Makati CBD | Where To Park'.
Unit: `src/lib/sitemap.test.ts`

**SEARCH-23.** 🟧 Paste a search link into the Facebook Sharing Debugger (or a Messenger chat). **Expect:** a large preview with the Where To Park image (1200×630: 'Find parking near you', the Google Play badge and a QR code), the site title and description. `/og-image.png` returns `image/png`. After an image change, press Scrape Again in the debugger to drop Facebook's cached preview.
Unit: `src/lib/sitemap.test.ts`

**SEARCH-24.** 🟧 Set `googleSiteVerification` in `web-host.json` and redeploy. **Expect:** the served HTML has one `<meta name="google-site-verification" content="…">`; with it empty there is none. Search Console verifies the URL-prefix property.
Unit: `src/lib/sitemap.test.ts`

**SEARCH-25.** 🟧 Scan the QR code on `/og-image.png` with a phone camera, from the full image and from a Facebook preview. **Expect:** it opens the Where To Park Play listing (`com.thebadcompany.wheretopark`); testers see the app, others see 'not found' until the app is public. `npm run og:image` reports OK at 1200, 600, 500, 400 and 360 px wide.

**SEARCH-28.** Tap a cluster of listings on the map. **Expect:** the cluster moves apart into the pins and smaller clusters inside it. The map zooms only far enough that every piece stays on the visible map. Each piece keeps its number, or P when free spots are not tracked. A full listing stays on the grey pin.
Unit: `src/components/map/clusterBreakup.test.ts`, `src/components/map/googleClusters.test.ts`

**SEARCH-31.** Cluster a listing with 4 free spots and three listings that do not track spots, and read the results sheet for that same set. **Expect:** the cluster shows 6+. One listing that does not track spots adds a + and no extra number (4 and one untracked shows 4+). Listings that do track spots show their sum with no +. The sheet says "4 listings · 6+ spots available". Each pin still shows its own number, or P when spots are not tracked.
Unit: `src/lib/availability.test.ts`, `src/components/map/googleClusters.test.ts`

**SEARCH-32.** On a result row, tap the camera-focus icon. **Expect:** that listing moves to the map centre. The map zooms so its farthest corner is 0.5 km from the listing. The results sheet stays at its current height. The search results stay as they are. The move does not refresh the search or show Search this area, including when Refresh when the map moves is on. Navigate still opens the maps app, and tapping the rest of the row still opens the listing.
Unit: `src/lib/distance.test.ts`, `src/lib/searchOnMove.test.ts`

## Listing details

**LISTING-01.** Open a published listing as a guest. **Expect:** Rates, Reviews, Photos, and About. Rates is selected and shows the listing's rates, with each rate's name on one line and its price on the next. About is last and shows who listed it, then the address. The header shows the name and, when the listing is verified, a blue circle with a white check on the same line as the name. It does not show Unverified. Available has a green background. Under the name, the lines are free spots with the last-updated time and See rates, then distance and estimated travel time, then the hours, then Overnight Allowed with a short window such as 7PM-6:30AM when overnight is on, then the rating, then how many people are viewing. Overnight Allowed is left out when overnight is off, and on a free listing. On Reviews, Photos, or About, tapping See rates selects Rates and brings that tab into view. The header does not list the areas or who listed it.
Unit: `src/lib/detailTabs.test.ts`, `src/lib/viewerPresence.test.ts`, `src/lib/overnight.test.ts`

**LISTING-02b.** 🟧 Open a listing with EV chargers, then one without. **Expect:** the first shows an outlined green ⚡ EV chargers badge next to the name; the second shows none.

**LISTING-02.** Open a free listing. **Expect:** the Rates tab shows Free parking instead of rate rows. The Overnight fee card is hidden. The header does not say Overnight Allowed.
Unit: `src/lib/rates.test.ts` (`cardRateText`)

**LISTING-03.** Open a paid listing that has overnight turned on, as a guest and as an owner. **Expect:** the Rates tab shows an Overnight fee card with the other rates. The amount is on its own line, and the hours are under it, such as "from 7:00 PM to 6:00 AM". The header says Overnight Allowed with the same window in short form, such as 7PM-6:30AM. Allow overnight is not on this screen. A listing with overnight off leaves that header line out.
Unit: `src/lib/overnight.test.ts`

**LISTING-05.** Open a listing that allows reservation requests, then one that does not. **Expect:** the first shows Reserve a spot as an outline button under Navigate. On About, the second says reservations are not allowed.
Unit: `src/lib/reservations.test.ts`

**LISTING-06.** Tap Navigate in the header. **Expect:** the button has a navigate icon and sits with Open Chat. The chosen maps app opens for that pin. When the affiliate link is due, Navigate opens that link and does not open maps.
Unit: `src/lib/navigation.test.ts`, `src/lib/affiliateLink.test.ts`

**LISTING-07.** As a guest, look for Report listing and Open Chat. **Expect:** Report listing is absent until sign-in. A signed-in driver sees it at the bottom of the tabs, and the form opens in a sheet. The listing's owner, managers, and staff do not see it. Staff assigned only to other listings still do. Open Chat is in the header with Navigate and opens that listing's thread, asking for sign-in when needed.
Unit: `src/lib/listingReport.test.ts`

**LISTING-08.** Open the photo strip, then the Photos tab. **Expect:** the strip opens a full-screen viewer. Photos are the operator's gallery plus review photos. Review photos are tagged "From a review". For a guest, the Photos tab is a grid of the same collection.
Unit: `src/lib/photoCollection.test.ts`, `src/lib/carousel.test.ts`, `src/lib/reviewPhotos.test.ts`

**LISTING-11.** On the Photos tab as an owner or manager, add a photo, drag it to a new place, then delete one. **Expect:** listing photos stay in the grid. They can be added (up to 8; the first is the cover) and dragged into a new order. Delete is an overlay button and asks before removing the photo. Review photos cannot be dragged or deleted here. A guest does not see these controls.
Unit: `src/lib/photoCollection.test.ts`

**LISTING-12.** On Android 13 or newer, add a listing photo, a chat photo, a review photo, a profile photo, a Contact Us image, and a payment proof photo. Then save a payment QR. **Expect:** each photo is chosen in the system photo picker. The app does not ask for access to all photos or videos. The QR still saves to Photos.
Unit: `src/lib/mediaAccess.test.ts`

**LISTING-09.** As a signed-in driver, write a review with stars, text, and photos, then report someone else's review. **Expect:** the review is saved. A review can be reported. The photo cap is 5.
Unit: `src/lib/listingReview.test.ts`, `src/lib/reviewPhotos.test.ts`, `src/lib/rating.test.ts`

**LISTING-10.** Tap Add shortcut, then open Shortcuts. **Expect:** the listing is saved. A guest's shortcuts merge into the account on sign-in.
Unit: `src/lib/shortcuts.test.ts`

**LISTING-13.** 🟧 On Listing details, tap Share. Open the link in a browser and on an Android phone with App Links for the public host. Then open `/location/not-a-uuid` and a deleted listing id. **Expect:** Android/iOS open the system share sheet; the web opens the browser share sheet or shows 'Link copied'. The link is `https://parkaboo.expo.app/location/<listing-uuid>`. Opening it shows that listing's details on the website and in the installed app (`wheretopark://location/<id>` works the same). A missing or invalid id, and a listing that cannot be loaded, show Listing not found.
Unit: `src/lib/listingLink.test.ts`

## Reservations and driver sessions

**RESERVE-01.** On a listing that allows requests, open Reserve a spot. **Expect:** the header is the listing name and the page heading is Reserve a spot. Vehicle fields sit under Vehicle, and ASAP, Start, and End sit under Schedule. ASAP starts checked. A saved vehicle can be picked, or a vehicle and plate typed. **ASAP** hides Start. End is optional unless the listing requires it. With no End, **Rate** is a heading like Vehicle and Schedule, with the rate name and the amounts in parentheses on the next line, such as Regular Rate (₱50 first 3h, then ₱20/h), and the stay total is not shown. **Reservation fee** uses the same heading style, sits below Rate, and the amount is followed by (paid before check-in). **Review details** opens its own screen. It labels Location and Vehicle, shows Start as ASAP when that is chosen, shows Rate the same way, puts Reservation fee below Rate, bolds the labels, and leaves a gap between **Request reservation** and **Back**. The fee note starts with PLEASE READ, says the reservation fee is non-refundable, names the listing's validity as the time to arrive once the fee is confirmed, and says a late arrival forfeits the fee. It then says the fee is paid online after approval, or now when skip approval is on, and the rest at the parking location. Under the note, a checkbox says "I have read and understood the information above." **Request reservation** stays off until that box is ticked. After the request is sent, Back does not return to the Reserve a spot form.
Unit: `src/lib/reservations.test.ts`, `src/lib/quotePreview.test.ts`, `src/lib/reservationPolicy.test.ts`

**RESERVE-01a.** On Reserve a spot, pick a saved vehicle that has no plate number. **Expect:** under the vehicle details preview, the form says "The selected vehicle has no plate number. Edit the vehicle's plate number in "Saved Vehicles" or select another option". **Review details** stays off. Picking a saved vehicle that has a plate, or Input details, hides that note.
Unit: `src/lib/reservations.test.ts`

**RESERVE-02.** Send a request whose vehicle is accepted by Main, then one whose vehicle is not. **Expect:** the first is assigned to Main. The second goes to the next area that accepts that vehicle. An area with no vehicle types selected accepts every type.
Unit: `src/lib/reservations.test.ts`, `src/lib/areas.test.ts`

**RESERVE-03.** Open Sessions and Reservations as the driver. **Expect:** the header is Sessions and Reservations. Sections are Waiting for approval, Approved for payment, Payment submitted, Ready to check in, Active, Previous, Rejected, and Cancelled.
Unit: `src/lib/reservations.test.ts`

**RESERVE-04.** Open a waiting request. **Expect:** the header is Reservation Detail. Amount due is centered at the top. The amount is shown twice as large. Under Amount due, a note says: Parking fee will be added upon check-in. Status is under Amount due, bold, color-coded, and has no date. Under Status, a note says the driver can pay the reservation fee once the operator has approved the reservation. Computation, Reservation info, Customer Info, and the action buttons follow. The action buttons have no card. Info shows listing and end when it is set. Area is not shown. Customer Info shows the profile photo or a default user icon, then the name with no User label, the vehicle type with its icon, and the plate. A reservation that starts ASAP does not show Start. Computation uses the same layout as Session. Parking fee starts collapsed. Tapping it shows Applied rate first, with the rate name and the actual rate, then the calculation when End is set. With no End, Parking fee shows ₱0, and there is no billed-hour calculation. Other fees is hidden when there are none. When there are charges, Other fees starts expanded, and tapping Other fees hides or shows the fee lines. When there is at least one payment, Paid starts collapsed. Tapping Paid hides or shows the payment lines. Edit returns to Reserve a spot. **Cancel reservation** is an outline button with danger text and border at the bottom of the action buttons. Tapping it opens a confirmation dialog with slide-to-confirm and Keep it. Open Chat is with the action buttons and opens the listing chat. Pull down to refresh the stay.
Unit: `src/lib/slideToConfirm.test.ts`, `src/lib/reservations.test.ts`, `src/lib/sessionDetail.test.ts`, `src/lib/walkIn.test.ts`

**RESERVE-05.** Open an approved reservation as the driver. **Expect:** the driver received one notification that the reservation was approved for payment. If the unpaid window is 5 minutes or less, that same notification also says the reservation will be cancelled if the fee is not paid in time. Under Amount due, a note says: Parking fee will be added upon check-in. Status is under Amount due. Under Status, copy says to pay the reservation fee by the unpaid deadline, and **Pay** opens Make Payment. Under that instruction, the same countdown as Make Payment is shown, with only the time bold and slightly larger. The clock is orange when less than one minute remains, and red when less than 10 seconds remain. **Cancel reservation** is an outline button with danger text and border at the bottom of the action buttons, and it opens the same confirmation dialog. After payment, cancel says the reservation fee is non-refundable. After proof is sent, Computation lists the reservation fee under Other fees. Paid starts collapsed. Tapping Paid shows the reservation fee payment, which has **see proof** and opens the attached photo. A rejected or cancelled request cannot be edited as if it were still waiting. A cancelled or auto-cancelled reservation has no **Pay** button, and Make Payment stays closed.
Unit: `src/lib/reservations.test.ts`, `src/lib/backFallback.test.ts`, `src/lib/sessionDetail.test.ts`, `src/lib/walkIn.test.ts`, `src/lib/unpaidReleaseClock.test.ts`

**RESERVE-06.** As staff, open a waiting request. **Expect:** the header is Reservation Detail. Amount due is centered at the top. The amount is shown twice as large. Under Amount due, a note says: Parking fee will be added upon check-in. Status is under Amount due, bold, color-coded, and has no date. Computation, Reservation info, Customer Info, and the action buttons follow. The action buttons have no card. Info shows listing and area. Customer Info shows the profile photo or a default user icon, then the name with no User label, the vehicle type with its icon, and the plate. Status includes a note that the driver will have 5 minutes to submit a payment, and once they do, staff will have 5 minutes to confirm or reject it, or it will be automatically confirmed and the driver will be allowed to check in. **Approve for payment** opens a confirmation dialog with that same note. Keep it leaves the request waiting. Reject opens a dialog with Slide to reject and Keep it. Cancel, Apply payment, and Add fee are absent until it is approved. After approval, **Cancel reservation** is an outline button with danger text and border at the bottom of the action buttons, and tapping it opens a confirmation dialog. After the driver pays the reservation fee, **Cancel reservation** is gone. Vehicle, plate, times, and rate cannot be edited. The area can be changed. After approval, the unpaid deadline is shown under Status. Computation uses the same layout as Session. Parking fee starts collapsed. Tapping it shows Applied rate first, with the rate name and the actual rate, then the calculation when End is set. With no End, Parking fee shows ₱0, there is no billed-hour calculation, and Start is hidden when the reservation starts ASAP. After check-in, Parking fee starts collapsed. Tapping Parking fee shows Applied rate first, with the rate name and the actual rate, then the calculation. Other fees is hidden when there are none. When there are charges, Other fees starts expanded, and tapping Other fees hides or shows the fee lines. When there is at least one payment, Paid starts collapsed. Tapping Paid hides or shows the payment lines. After check-in, the header is Session and Start can show. Pull down to refresh the stay.
Unit: `src/lib/reservations.test.ts`, `src/lib/sessionDetail.test.ts`, `src/lib/walkIn.test.ts`

**RESERVE-07.** On Availability, open the Reservations tab. **Expect:** a waiting reservation is tagged For Approval. After approval it is tagged Approved for payment, then Payment submitted, then Ready to check in.

**RESERVE-08.** Check in a walk-in. **Expect:** there is no approval step. It is treated as already approved.

**RESERVE-09.** On List Your Space or Edit listing, turn reservation requests on, then off. **Expect:** the reservation fee, unpaid window, validity, Require end date and time, Skip approval for payment, and Note for drivers are shown only while requests are on. The fee is whole pesos of at least ₱1. Each window is at least 1 minute. Free parking cannot turn requests on. A blank note is allowed. More than 500 characters is refused. After a driver sends a request, a saved note appears in an alert, and the same text is in the chat with that listing. Editing a request does not show the alert again.
Unit: `src/lib/reservations.test.ts`, `src/lib/reservationPolicy.test.ts`

**RESERVE-10.** After approval, open Make Payment, attach proof of payment, and submit. **Expect:** the screen header is Make Payment. **Amount to pay** is at the top, with the reservation fee in large type. Under the non-refundable note, a clock counts down until the unpaid reservation is cancelled. It reads "Your spot will be released in {{minutes}}:{{seconds}}", or "Your spot will be released if unpaid in {{seconds}}s." when less than one minute is left. Only the time is bold and slightly larger. The clock is orange when less than one minute remains, and red when less than 10 seconds remain. When the countdown reaches zero, only Amount to pay remains, with: Sorry, your reservation has been cancelled because the payment window has expired. Please make a new reservation. Submit stays off until a photo is attached. A prominent **Instructions** label says: Pay using one of the payment options below and upload a screenshot of your transaction receipt by tapping on "Attach proof of payment". The Attach proof of payment button sits under those instructions, centered and 80% as large as a full-width button, with no extra Attach proof of payment label. Choosing a photo opens the system photo picker and does not open a crop screen. On Android 13 or newer, the app does not ask for access to all photos or videos. The uploaded receipt is centered. A pencil icon changes it, and a trash icon removes it. **Submit** is above Payment Options, with a horizontal divider between them. Payment Options lists each saved GCash or Maya account with the type, then Account Name and Account No with each value on the next line in larger type, and a small QR thumbnail. Tapping the thumbnail opens the QR code fullscreen. A download icon under the thumbnail saves the image. On Android 13 or newer, saving the QR does not ask for access to all photos. After submit, Paid starts collapsed. Tapping Paid shows the reservation fee payment, which has **see proof**, and a tap opens the photo fullscreen. The driver can replace the photo until payment is confirmed. Under Status, the driver sees that the listing can confirm or reject the proof, and that it is confirmed automatically within 5 minutes if they do neither.
Unit: `src/lib/reservations.test.ts`, `src/lib/sessionDetail.test.ts`, `src/lib/walkIn.test.ts`, `src/lib/paymentOptions.test.ts`, `src/lib/unpaidReleaseClock.test.ts`, `src/lib/mediaAccess.test.ts`

**RESERVE-11.** As staff, open a reservation with proof submitted, then tap the payment notification. **Expect:** **Cancel reservation** is not shown. Computation lists the reservation fee under Other fees. Paid starts collapsed. Tapping Paid shows the reservation fee payment, which has **see proof**. Status says to confirm or reject the payment within 5 minutes, or it is confirmed automatically. Confirm payment sets Valid until. **Reject payment** asks for confirmation. After reject, the driver can submit proof again. Reservation info shows Valid until: {time}, in the same format as Start and End, and it cannot be edited. **Check in** is available only after payment is confirmed. Tapping it asks for confirmation. After check-in, Session info does not show Valid until. The payment notification opens the staff session. After confirmation, the driver sees Valid until: {time} in Reservation info. Status shows Ready to check in. Under Amount due, a note says: Parking fee will be added upon check-in. Under Status, a countdown reads "Please check in within {{minutes}}:{{seconds}} to avoid forfeiting your reservation." Only the time is bold and slightly larger.
Unit: `src/lib/notificationRoute.test.ts`, `src/lib/sessionDetail.test.ts`, `src/lib/walkIn.test.ts`, `src/lib/checkInClock.test.ts`

**RESERVE-12.** After payment is confirmed, tap **Check in** and confirm. **Expect:** the stay leaves Reservations and joins Sessions / Active. Occupancy counts it from check-in. Cancel is gone. The header is Session, and the note that the parking fee will be added upon check-in is gone. The driver notification title is Reservation checked in. Staff End session as usual.

**RESERVE-13.** Leave an approved reservation unpaid past the payment window, then leave a confirmed reservation past Valid until. Leave a submitted payment unreviewed for 5 minutes. **Expect:** each unpaid or past-validity stay is cancelled automatically. After unpaid cancel, the driver cannot pay, and staff cannot check in. After Valid until cancel, staff can check in with the already confirmed fee. The unreviewed payment is confirmed automatically, and Valid until starts. The driver is reminded 5 minutes before each deadline. When the unpaid window is 5 minutes or less, that reminder is part of the approval notification. The check-in reminder says the reservation will be cancelled if the driver does not check in in time. The Valid until cancel notice says the driver did not check in in time.
Unit: `src/lib/sessionDetail.test.ts`

**RESERVE-14.** Cancel a reservation after the fee was paid, then open the staff refund. **Expect:** the refundable amount leaves the reservation fee out. Other payments stay refundable.

**RESERVE-15.** Turn on Skip approval for payment, then send a request. **Expect:** the reservation is Approved for payment at once. The driver receives one payment notification. **Pay** is available, and the unpaid window has started. Staff do not see Approve for payment. A same-plate overlap is refused when the request is sent.

## Pricing

**PRICE-01.** Save an hourly rate, a daily rate, a flat-then-hourly rate, and a monthly rate. **Expect:** each type requires its own amounts. Flat-then-hourly also requires the first-N hours and the succeeding hourly amount. The breakdown for that type reads "Flat for first Nh" and "N succeeding hours".
Unit: `src/lib/rates.test.ts`

**PRICE-02.** Quote an ordinary stay while a monthly rate exists, and quote a stay with the monthly rate chosen. **Expect:** the ordinary stay is not priced as monthly. The chosen monthly rate is used only when it is selected. The Rates preview stays hourly and does not switch onto monthly.
Unit: `src/lib/quotePreview.test.ts`

**PRICE-03.** Limit a rate to weekdays and a date range in an area that takes only some vehicles (🟧 no per-rate vehicle). Start a stay on a Manila day outside that limit. **Expect:** that rate is not used. The default rate still applies: every day, no dates, no vehicle, no area.
Unit: `src/lib/rateForm.test.ts`, `src/lib/rates.test.ts`

**PRICE-04.** Try to delete the default rate. **Expect:** it is refused, and 🟧 no rate offers Set as default (PAD-6). Deactivating a rate that is in use moves those hours onto the rates still in effect.
Unit: `src/lib/rates.test.ts`

**PRICE-07.** 🟧 On a listing with Main (all vehicles) and a motorcycle-only area, open Rates. **Expect:** the default rate is on top, then a Main section and a motorcycle-area section. Add rate to <area> is under that section's rates and shows a plus icon. Add a rate from the motorcycle section: the form has no Vehicle field, no listing name, and no Applies to sessions line; the row shows Motorcycle. Open **Price preview**: a bottom sheet with Close on the right of the title, and Area chips; picking the motorcycle area limits the vehicle chips to Motorcycle and the quote uses that area's rate; Main quotes with the default. On a single-area listing there is no extra Rates heading and no vehicle line, and the sheet has no Area choice.
Unit: `src/lib/areaRates.test.ts`, `src/lib/rateForm.test.ts`

**PRICE-08.** 🟧 Check in a walk-in in the motorcycle area, then one in Main. **Expect:** the rate list and Automatic use that area's rates plus the default; Main doesn't show the motorcycle area's rates. Move a reservation to the other area: an automatic rate is picked again for it.

**PRICE-09.** 🟧 Open that listing's Location details, then a single-area listing. **Expect:** with 2+ areas the default comes first, then each area's rates under its name (areas with no rates are left out). Once every area has its own rate, Listing details and Rates leave out the seeded default, including a single-area listing. Otherwise a single-area listing looks as before. In search, a monthly rate only in the motorcycle area makes the listing match Monthly for Motorcycle or no vehicle, not for Car.
Unit: `src/lib/areaRates.test.ts`

**PRICE-10.** 🟧 Delete an area that has a reservation, then one with an open session, then one with neither but with rates. **Expect:** the first is refused ('This area has reservations…'), the second too ('This area has open sessions…'). The third is deleted, and its rates disappear from Rates and are no longer used for pricing. 🟧 The area is gone from Areas, Availability tabs, check-in and reservation area choices, Location details and search vehicle matching; its spots leave the listing's totals; an ended session from it still shows its name; a new area can use the same name; Main has no Delete and the server refuses it.

**PRICE-05.** Turn overnight on and quote a stay that crosses the window, including one that crosses midnight, and one that sits entirely inside the window. **Expect:** overnight hours are left out of the hourly total. One overnight fee is added per night the stay covers. The line reads "Overnight: 1 night". A stay entirely inside the window is the overnight fee only. A monthly stay is unchanged.
Unit: `src/lib/overnight.test.ts`

**PRICE-06.** Turn Free parking on and quote a stay. **Expect:** the price is ₱0 and the breakdown says Free. Overnight and saved rates are not used. The rate list on the Rates screen stays available.

**PRICE-10.** Price an open stay that has run for less than an hour, less than a day, and less than a month. **Expect:** an hourly rate bills at least 1 hour, a daily rate bills at least 1 day, and a monthly rate bills at least 1 month. A reservation quote with no End still shows no stay total.

## Walk-in sessions and money

**WALKIN-01.** Open Check In for an area. **Expect:** area, vehicle, plate, start defaulting to now, optional end, and a rate of Automatic or a chosen rate. The planned price is shown before save. Saving returns to Availability.
Unit: `src/lib/walkIn.test.ts`, `src/lib/dateTimeField.test.ts`

**WALKIN-02.** Set an end at or before the start, and leave the start empty. **Expect:** both are refused. An end after the start is accepted.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-03.** Check in a plate that already has an open session at that listing. **Expect:** the save is refused and names the plate, with a way to open the existing session.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-04.** Check in to an area that is full or switched to Full. **Expect:** a confirmation is shown. Confirming still creates the session.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-05.** 🟧 Open an open walk-in as staff. **Expect:** Amount due is centered at the top. The amount is shown twice as large. Status is under Amount due, bold, color-coded, and has no date. Computation, Session info, Customer Info, and the action buttons follow. The action buttons have no card, no Actions heading, and no note about how the amount is worked out. Info shows listing and area. Customer Info shows the profile photo or a default user icon, then the name with no User label, the vehicle type with its icon, and the plate. Parking fee starts collapsed. Tapping Parking fee shows Applied rate first, with the rate name and the actual rate, such as Standard Rate (₱50 first 3h, then ₱20/h), then the calculation. There is no How this is calculated toggle. Other fees is hidden when there are none. When there are charges, Other fees starts expanded, and tapping Other fees hides or shows the fee lines. When there is at least one payment, Paid starts collapsed. Tapping Paid hides or shows the payment lines. If End is not set, **(running)** sits under Amount due and next to Parking fee. A stay with End set does not. Session info does not show Valid until. Apply payment and Add fee come first, then **Edit details**, which opens Edit details. There is no Open Chat. End session is available. Pull down to refresh the stay.
Unit: `src/lib/walkIn.test.ts`, `src/lib/sessionDetail.test.ts`

**WALKIN-06.** 🟧 Open Edit details for a walk-in, then for a reservation. **Expect:** the walk-in can change vehicle, plate, times, rate, and note. Saving returns to the Session page and a toast says 'Session saved'. The reservation cannot be edited on this screen.

**WALKIN-07.** 🟧 Apply a payment for part of the balance, then end the session while a balance remains. **Expect:** cash or another method is recorded, with an optional note. A toast says 'Payment of ₱X recorded' over the Session page. Ending offers to record the remaining payment or, when allowed, waive it with a reason.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-08.** 🟧 End a session that was overpaid, and cancel a reservation that already had a payment. **Expect:** a refund can be recorded for the extra amount. On a cancelled reservation, the refundable amount leaves the reservation fee out. A toast says 'Refund of ₱X recorded'. The form errors (amount too high, and so on) stay on the page and are not toasts.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-09.** 🟧 Open Add fee on a session with saved fees. Tap a saved fee. **Expect:** it is applied immediately (no **Add fee** button; no amount or quantity to edit). The Session page reloads with the fee in the balance, and a toast says 'Added <fee> ₱X' (no green banner in the page). Tapping the same fee twice quickly adds it only once.

**WALKIN-09b.** 🟧 Open Add fee on a listing with no saved fees, then on one that has some. **Expect:** the **Saved fee** label has a **+** on its right. With none, the screen says 'No saved fees yet. Tap + to add a fee.' The custom form is not on the page until **+** is tapped, when **Add custom fee** opens in a bottom sheet. Submitting a name and amount adds it to the session as an additional charge with no preset (it is not added to Saved fees) and returns to the Session page, with a toast 'Added <fee> ₱X'. Close dismisses the sheet without adding. An additional fee can be removed while the session is open; a toast then says 'Removed <fee> ₱X'. A waiting reservation cannot take a fee, and Apply payment is hidden for it.
Unit: `src/lib/walkIn.test.ts`

**WALKIN-10.** 🟧 Open a staff session for a reservation booked by a driver (including one that has already started), then a walk-in. **Expect:** the reservation shows **Open Chat**, which opens that driver's thread. The walk-in has no Open Chat button.

**WALKIN-11.** 🟧 On the staff Session page, approve a waiting reservation, reject another, and change a reservation's area. **Expect:** a success toast appears over the page for 'Reservation approved', 'Reservation rejected', and 'Area updated'. None of these appear as green text in the page. Errors stay as on-page messages, not toasts.

**TOAST-01.** 🟧 After a success on the Session page, Availability (check-in, held spaces, session ended, reservation cancelled), Areas, Fee presets, Rates, Staff, Profile, Accounts, Vehicles, Moderation, System Settings, List Your Space (photo failed after submit), Listing details (review, report, shortcut), and Notifications (accept/decline invite). **Expect:** the confirmation is a toast at the top, just below the header, with a red-orange background and white text for an error, a yellow background and dark text for info, and a green background and dark text for a success, the same on every screen, and it fades after about 3 seconds without moving the page layout. Form and validation errors stay on the page and are not toasts.
Unit: `src/lib/toastColors.test.ts`

## Availability

**AVAIL-01.** Open Availability and switch areas. **Expect:** the listing name is shown with a hamburger to its right. A monitored area shows 🟧 'Free Spots' and the free count as a number (no '/ total') with − and + beside it, and the Full switch (🟧 the pencil to the slots editor is hidden for now).

**AVAIL-01a.** 🟧 On Availability, press + and − on Free Spots. **Expect:** each press changes the number by one and saves straight away; + can go above the area's total spots; − is disabled at 0. Start and end a session in that area: the number goes down and up by one. Turn the Full switch on: its thumb keeps the default colour, and the number still shows the real count. An unmonitored area shows Available or Full. Sessions and Reservations are separate tabs, each with its own plate filter. A card does not show the listing name. **+** opens Check In for the selected area.
Unit: `src/lib/areas.test.ts`, `src/lib/walkIn.test.ts` (`filterByPlate`)

**AVAIL-01b.** On Availability, tap the hamburger to the right of the listing name. **Expect:** the listing menu opens. Availability is not an option on that menu. Back from the menu returns to Availability. Back from Availability returns to My listings.
Unit: `src/lib/listingRoutes.test.ts`, `src/lib/backFallback.test.ts`

**AVAIL-02.** With a monitored area, start an open session, set Reserved and Unavailable, and switch the area to Full. **Expect:** free spots are total minus started open sessions, minus Reserved, minus Unavailable, and never below zero. Full makes drivers see zero spots. A future reservation does not take a spot until it starts. Unmonitored areas add no number. The listing is full only when every area that takes the vehicle is full.
Unit: `src/lib/availability.test.ts`, `src/lib/areas.test.ts`

**AVAIL-03.** In the slots editor, set Reserved and Unavailable above the total, then set them within the total. **Expect:** the first is refused. The second reduces the free count. The counts are not named parking bays.
Unit: `src/lib/availability.test.ts`

## Listing management

**MANAGE-01.** Open My listings as an owner or staff member. **Expect:** each listing shows free spots or Full, and its verification state. Tapping a listing opens Availability for that listing. **+ Add a listing** starts onboarding. A rejected listing can be resubmitted.
Unit: `src/lib/areas.test.ts`, `src/lib/listingRoutes.test.ts`

**MANAGE-02.** Complete List Your Space with a name, a pin, rules, photos, areas, and the reservation-requests switch. Leave the address blank. **Expect:** the address field is on the pin step. The blank address is filled from the pinned place. The review step does not show the pin or its coordinates. The listing is submitted hidden, and it stays out of search until an admin publishes it.
Unit: `src/lib/geocoding/address.test.ts`, `src/lib/pinRestore.test.ts`

**MANAGE-02b.** 🟧 Submit List Your Space for a paid listing, then for a free listing; then make the photo upload fail and tap **Continue without photo**, and make a later step fail and tap **Open listing**. **Expect:** each time Availability for the new listing opens, not Location details. Back from Availability does not reopen the form.
Unit: `src/lib/listingRoutes.test.ts`

**MANAGE-02c.** 🟧 On List Your Space step 1, turn on **EV Charging** (it starts off), finish, and publish the listing. Repeat without turning it on. **Expect:** the review says 'EV Charging: Yes' (then 'No'). The first listing shows the ⚡ badge on Listing details and its result card and appears with the ⚡ EV chargers search filter on; the second does not.
Unit: `src/lib/searchFilters.test.ts`, `src/lib/searchLink.test.ts`

**MANAGE-02d.** 🟧 On Edit listing, toggle **EV Charging** and save, then reopen Edit. **Expect:** the switch shows the saved value; Listing details and the EV search filter follow it. A staff member (not owner/manager) cannot change it.

**MANAGE-03.** On the Areas step, leave Track capacity off, then turn it on, enter a number, and turn it off. Try 0 while it is on. On the Rates step, turn Free parking on, then turn it off. **Expect:** the Areas step starts with Main and a note about separate vehicle areas and valet. Track capacity starts off and the capacity field is hidden. Its note reads "Control the number of spots are free" whether the switch is on or off. The review does not show the spot count. Turning tracking on shows the field and the count on the review. 0 is refused, and Next stays on Areas. A whole number of at least 1 is kept when tracking is turned off again. Add area shows a plus icon. An extra area is removed with a trash icon. Main has no trash icon. Deleting the last area is refused. The Rates step has no Track capacity and no Total capacity. Free parking hides the rate fields, and a rate is not required. The Rules step has no Cash only note. Place search and ◎ work on the pin map. Dragging the map pans the map rather than the form. There is no restore-pin button, because a new listing has no saved pin.
Unit: `src/lib/listingAreas.test.ts`, `src/lib/listingCapacity.test.ts`, `src/lib/pinRestore.test.ts`

**MANAGE-04.** Open a listing menu as an owner or manager, then as staff. **Expect:** each button has an icon. Owners and managers see Sessions and Reservations, then View listing, then Areas, Rates, Fee presets, and Staff, then Messages, then Edit details. Staff see Sessions and Reservations, View listing, and Messages. Availability is not an option. Fee presets are hidden when the listing is free, and Rates stays. Delete listing stays last for an owner or manager.
Unit: `src/lib/listingRoutes.test.ts`

**MANAGE-04a.** On the listing menu, open Sessions and Reservations. **Expect:** Sessions and Reservations are separate tabs, each with its own plate filter. Ended and cancelled stays are listed. A card does not show the listing name. Show active only starts unchecked. Checking it hides the inactive stays. Tapping a row opens that stay, and Back returns to this list. When reservation requests are off, the Reservations tab shows a centered note under the tab headers that this listing is not accepting reservations, and that reservation requests can be turned on in Edit details. The note is absent on the Sessions tab and when requests are on. On the Reservations tab, Show active only and the plate filter appear only when the listing has a recorded reservation. No reservations is not shown while requests are off.
Unit: `src/lib/listingSessions.test.ts`, `src/lib/walkIn.test.ts`, `src/lib/backFallback.test.ts`, `src/lib/reservations.test.ts`

**MANAGE-05.** Delete a listing that has an open session, then delete one that does not. **Expect:** the first is refused and offers a way back to Availability. The second asks for a slide to confirm, then deletes.
Unit: `src/lib/deleteListing.test.ts`, `src/lib/slideToConfirm.test.ts`

**MANAGE-06.** Edit the listing. Move the pin, clear the address, change Free parking, and change the reservation-requests switch and its note. **Expect:** the address field is on the pin picker. A blank address is filled from the pin. A restore control appears only after the pin moves away from the saved position and puts it back. Spot capacity is not on this screen. There is no Photos section. Manage areas opens Areas. Free parking is on this screen and saves with the form. Turning it off stops counting spots and keeps the capacity number. A successful save closes the form and returns to the listing menu. Reopening Edit shows the saved reservation switch and note, including while the listing is still hidden.
Unit: `src/lib/geocoding/address.test.ts`, `src/lib/pinRestore.test.ts`

**MANAGE-07.** Open Areas. Try to rename or delete Main, add an area, and delete another area. **Expect:** the listing name is not shown. The list has no name field. **+ New area** opens a sheet with the name and Add area. Main is listed first and has no delete. Its name is read-only. Deleting another area asks first.
Unit: `src/lib/areas.test.ts`

**MANAGE-08.** Edit an area's monitoring, total, and vehicle types, leaving every type unchecked. **Expect:** no types selected means every type. A monitored area stores a total.
Unit: `src/lib/areas.test.ts`

**MANAGE-09.** On Rates, open Edit rate, and use a rate row. **Expect:** the listing name is not shown. A single area has no extra Rates heading and no vehicle line under it. Add rate is under the list and shows a plus icon. Price preview is at the bottom. Hide archived is not shown. Each rate is edited with a pencil. Edit rate does not show the listing name or an Applies to sessions line. Free parking is not on this screen. 🟧 Neither Rates nor New/Edit rate has Track capacity (it is on Areas). The preview uses the same price function as a real stay, including a flat-rate split and an overnight line when the sample hours fall in the window. A row can be activated, deactivated, or archived (🟧 no Set as default, and no archived list). Errors on Rates and Edit rate are alerts. Deactivating or archiving a rate assigned to an area is refused with an alert that names the area. A problem with Price preview stays in the sheet. Leaving a rate unselected on Area rates does not archive it.
Unit: `src/lib/listingCapacity.test.ts`, `src/lib/quotePreview.test.ts`, `src/lib/rates.test.ts`, `src/lib/areaRateAssign.test.ts`

**MANAGE-10.** Create a rate and edit one. **Expect:** the form has type, amounts, days of the week, and effective dates, and no Vehicle field. Dates are Manila days, and the end date covers that whole day. Saving returns to the list. The default rate's edit does not send a vehicle, an area, or an inactive flag.
Unit: `src/lib/rateForm.test.ts`

**MANAGE-11.** Add a fee preset, then edit one. **Expect:** the listing name is not shown. The list has no form. **+ New preset** opens a sheet with the name and amount. Edit opens that same sheet. It is a named extra charge that staff can later apply on Add fee.

**MANAGE-12.** Invite staff by an email that has an account, and by one that does not. **Expect:** the listing name is not shown. The members list has no invite form. **+ Invite staff** opens a sheet with email and phone. The screen does not say whether the account exists. The person is not added immediately. They get a notification with Accept and Decline and appear in Members only after Accept. Resend waits three minutes. An invite can be limited to specific listings.
Unit: `src/lib/staffInvite.test.ts`

**MANAGE-13.** As an owner or manager, open Reports and then Collections. **Expect:** the listing dropdown starts on All listings. The date-range dropdown under it starts on Today, in Philippine time. Custom opens the system date picker for the start and the end, not a text field. Payments is one total, not split by method. Collected is payments minus refunds. Extra fees are not shown. Waivers and refunds follow the dates. Still to collect is the open balance now, and the note says it does not follow the dates. A payment line shows the time, listing, plate, method, amount, and who recorded it. Staff who are not an owner or manager do not see Reports.
Unit: `src/lib/collections.test.ts`, `src/lib/sidebar.test.ts`

**MANAGE-15.** As an owner or manager, open Reports and then Reservation earnings. **Expect:** the Reports card is titled Reservation earnings, with the subtitle Your earnings from accepting reservations. The report header is Reservation earnings. Tabs are Pending Validation, Approved, Paid, and Invalid. Each tab shows the total potential payout with two decimal places. A newly collected reservation fee is in Pending Validation. The platform fee is 20% unless the listing has another rate. Fees are grouped by date, newest first. A card shows the listing, then the plate on the next line with the vehicle type icon to its left, in the same font size as **Reservation fee:**, then **Reservation fee:** next to the amount, all in normal weight and the normal font color, with tight line spacing. The payout is on the right in a larger green amount, with two decimal places and no bold. The card does not show the collected date or time. Tapping a card opens Payment details, with the reservation listing, plate, vehicle, and start, a link that opens Reservation Detail or Session, the payment type, the attached proof of payment, and the total amount paid. Staff who are not an owner or manager do not see Reports.
Unit: `src/lib/reservationFees.test.ts`
Unit: `src/lib/reservationFees.test.ts`, `src/lib/backFallback.test.ts`

**MANAGE-14.** On List Your Space, add more than one photo, and remove one. Open Edit listing. **Expect:** List Your Space accepts several photos, up to 8. The first photo is the listing cover and is not labeled Cover. Add photos shows a plus icon. Each photo is removed with a trash icon over the photo. Removing the first makes the next photo the cover. A photo that fails to upload leaves the form open. Edit listing has no Photos section. Listing photos are changed on Listing details.
Unit: `src/lib/listingPhotos.test.ts`

**MANAGE-15.** On List Your Space, tap Next with the name empty, then on the rate step with a rate missing, then submit with a reservation note that is too long. On Edit listing, save with the name empty. **Expect:** the form stays on the step that has the problem, the field is outlined, and the cursor is in that field. The review step jumps back to the field. Editing the field clears the outline.
Unit: `src/lib/listingForm.test.ts`, `src/lib/rates.test.ts`

**MANAGE-16.** On List Your Space and on Edit listing, press the header back button or the system back button, then press it again from a later step. **Expect:** a dialog asks "Leave this form?" and says what was entered will not be saved. Stay keeps the form. Leave closes it. The step Back button moves to the previous step without asking. After a successful submit, the form closes without asking.
Unit: `src/lib/listingLeave.test.ts`

**MANAGE-17.** On List Your Space's Rules step and on Edit listing, enter Rules and save. **Expect:** the field is labeled Rules. The review shows that text, or None when it is blank. Reopening Edit shows the same text.

**MANAGE-18.** On List Your Space's Areas step and on Edit listing, try to continue with no vehicle type, then pick Car and Motorcycle, then pick every type. **Expect:** none selected is refused. That area allows only the picked types. Every type selected allows all vehicles. Other areas are unchanged. The review says Car, Motorcycle, or All vehicles. Edit starts with every type on when the area has no restriction. Step 1 of List Your Space has no Allowed vehicles field.
Unit: `src/lib/listingAreas.test.ts`, `src/lib/areas.test.ts`

**MANAGE-19.** On List Your Space and on Edit listing, leave Open all day off and try to continue without times, then pick an opening and closing time with the system time picker. Turn Open all day on and save. **Expect:** the time fields are shown first, with no Business hours heading and no note under Open all day. Missing times are outlined. The review and Listing details show the times in 12-hour form, such as 8:00 AM, or Open all day. Reopening Edit shows the saved choice.
Unit: `src/lib/listingHours.test.ts`

**MANAGE-20.** On List Your Space, open the rate step, go to the next step, then come back. **Expect:** Regular Rate's sheet is open, it starts as flat then hourly, every day is selected, and the amounts are empty. Regular Rate is not in the list until Save. Closing the sheet leaves the list without it. Coming back to the step does not open the sheet again. Each step opens scrolled to the top. The last step says the operator can change the details or add areas, rates, and fees while the listing is being reviewed, and it does not say the listing can go live before it is verified. The button reads Submit for review.
Unit: `src/lib/rates.test.ts`

**MANAGE-21.** On List Your Space, choose Public, then check the review. **Expect:** Commercial, Residential, and Public are the choices. The review says Public.
Unit: `src/lib/listingType.test.ts`

**MANAGE-22.** Open the last step of List Your Space as an admin, then as someone who is not an admin. **Expect:** an admin sees Mark as verified, then Publish now, both off, with no note under either switch. The note still says the listing stays hidden until an admin publishes it, and the button reads Submit for review. Turning on Publish now changes the button to Publish now and says the listing will be published and stay unverified. Turning on Mark as verified says it will be verified and stay hidden until it is published. Turning on both says it will be verified and published. Someone who is not an admin does not see the switches, and the listing is submitted hidden and unverified.

Unit: `src/lib/listingRelease.test.ts`

**MANAGE-23.** On List Your Space, add a second area, then open Rates. Close the sheet, go back to Areas, add another area, and open Rates again. Limit Regular Rate to weekdays and to one area, and add a weekend rate for the other area. Try Next while a day is still open. Try to delete a rate. **Expect:** one note under Rates says to configure rates for the areas from the previous step, and on the same line that discounts and other fees can be added later on the listing's menu. Free parking has space under it before the rates. Add rate shows a plus icon. The first time Rates opens, Regular Rate's sheet is already open, linked to every area then, with every day selected and the amounts empty. Regular Rate is listed only after Save. Closing the sheet leaves it off the list. The area added after going back is not linked to a rate that was already saved. At least one day is required. The keyboard Next key moves from the name through the amount fields, and the last amount field says Done. The focused field stays above the keyboard. The list shows each rate read-only, with a pencil and a delete icon. Days, Area or Areas, and Vehicles are labeled, and those lines sit close together. Days show Weekdays, Weekends, or Any day when the selection is exactly that. Edit opens a sheet, and only that rate can be changed. Delete asks first, and Cancel leaves the rate in place. The vehicles line follows the selected areas. Next is refused with one line per area. An area with no rate says it doesn't have one. An area missing some days names those days. With every area covered on every day, Next continues. After the listing is saved, Listing details and Rates list the rates from this step and do not list Standard Rate. Free parking hides the list and does not require a rate.
Unit: `src/lib/listingRates.test.ts`, `src/lib/areaRates.test.ts`, `src/lib/keyboardReveal.test.ts`

**MANAGE-24.** Open an area, then Edit its rates. Select a rate from another area, add a new rate, and save the area. Try to save with a day still open. Close the area with no changes, then change the name and close it. On Rates, deactivate a rate that is assigned to the area. **Expect:** the area lists its rates. Area rates lists existing rates to select, and Add rate uses the same form as List Your Space. Saving is refused until every day has a rate. The message names the area and the missing days, or says the area doesn't have a rate. Free parking does not require a rate. Closing with no changes does not ask. After a change, closing asks first, and Stay keeps the form. Deactivating or archiving an assigned rate is refused with an alert that names the area. A rate that is not selected stays in place and is not archived.
Unit: `src/lib/areaRateAssign.test.ts`, `src/lib/listingRates.test.ts`, `src/lib/listingLeave.test.ts`

**MANAGE-25.** On List Your Space's Rates step and on Edit listing, turn Allow overnight on with the price empty, then with the same start and end, then with a start, a different end, and a price. Tap Save, then the pencil, then try the next step without saving again. Turn Free parking on. **Expect:** the switch is hidden while Free parking is on, and there is space under Allow overnight. The hours and price sit under the switch. Start and end use the system time picker and show as a 12-hour clock, such as 10:00 PM. An empty price or matching times stays open and outlines that field. Save with a valid window, including one that crosses midnight, replaces the fields with the start, the end, the price, and a pencil. The pencil opens the fields again. Next, and Save changes, stay put until Save. The review shows the price and the window, or Off. Saving the listing stores it. Reopening Edit shows the saved line and the pencil. Listing details shows an Overnight fee card, with the hours under the amount, and not the switch.
Unit: `src/lib/overnight.test.ts`, `src/lib/listingForm.test.ts`

## Chat and notifications

**CHAT-01.** Open Messages as a driver, then as staff. **Expect:** the driver sees their own conversations. Staff also see driver threads on their listings. A row shows the latest message and an unread mark. Opening a row opens that thread. A `driverId` on the chat route opens that driver's thread. After a reservation request, the thread shows Reservation made and does not show Session started. After staff check in the reservation, the thread shows Reservation checked in, and Session started appears.

**CHAT-02.** Send a text and a photo in a thread. **Expect:** both appear. The photo uses a signed URL and is not signed again while the URL is still fresh.
Unit: `src/lib/signedUrls.test.ts`, `src/lib/inbox.test.ts`

**CHAT-03.** Open Notifications and tap a reservation request, a decision, a chat, a listing review, a staff invite, an admin item, and an unknown type. **Expect:** the request opens the staff session, the decision opens the driver's session, the chat opens the thread, the review opens the listing, the invite stays on Notifications so it can be accepted or declined, the admin item opens the matching admin screen, and the unknown type stays on the list. The tapped row is marked read.
Unit: `src/lib/notificationRoute.test.ts`

**CHAT-04.** Sign in on Android. **Expect:** the device push token is registered. Tapping a push opens the same screen as the matching notification. A new chat message arrives as a push and does not add an in-app notification row.

**CHAT-05.** As an admin, turn one push type off, then trigger that event. **Expect:** the phone push is skipped. The in-app notification is still created.
Unit: `supabase/functions/send-push/lib.test.ts`

## Account

**ACCOUNT-01.** Create an account with email and password, then sign in. **Expect:** the email is trimmed and lower-cased. A bad email or a short password is refused with a readable message. The password can be shown and hidden.
Unit: `src/lib/emailAuth.test.ts`

**ACCOUNT-02.** Look for phone sign-in. **Expect:** it is hidden unless `PHONE_SIGN_IN_ENABLED` is on.
Unit: `src/lib/emailAuth.test.ts`

**ACCOUNT-03.** Sign in with Google as a new account, then open a page that required sign-in. **Expect:** Continue with Google shows the Google logo on a white button with a gray border. The signing-in screen does not stay on "Signing in with Google…". A new account asks for a display name. After Google, the person returns to the `next` path when it is an in-app path. Anything else returns to Find Parking.
Unit: `src/lib/oauthCallback.test.ts`, `src/lib/authReturn.test.ts`

**ACCOUNT-20.** Fail a Google sign-in (cancel it, or use an account the server refuses). **Expect:** the signing-in screen replaces "Signing in with Google…" with the error and **Back to sign in**. It does not stay on the spinner until the person leaves the screen. Back to sign in opens Sign in.
Unit: `src/lib/oauthCallback.test.ts`

**ACCOUNT-04.** On Accounts, add an account, switch to it, sign out of one, and continue as a guest. **Expect:** saved accounts stay on this device. Add account opens Sign in with "Add an account: sign in with its email or Google" and no second line under the logo. The list stores no secrets. A profile photo is kept until the account is removed.
Unit: `src/lib/accounts.test.ts`

**ACCOUNT-05.** On Profile, change the display name and photo, and link Google. **Expect:** the name and photo save. The phone is shown when the account has one. The photo is the one used in chat and reviews.
Unit: `src/lib/avatar.test.ts`

**ACCOUNT-06.** Save two vehicles and mark one as current. **Expect:** the list has no form. New vehicle is at the bottom of the list and opens a sheet with a name starting at Car 1 for Car, which follows the type until the name is edited, a vehicle type with its icon, and an optional plate number. The focused field stays above the keyboard. The current vehicle is first and its row starts with the type icon. (current vehicle) is on its own line under the type and plate. The pencil opens Edit vehicle with the name, type, and plate filled in, and saving changes that vehicle without changing which one is current. The others have Mark as current. Find Parking uses the current vehicle's type. Reserve a spot can pick a saved vehicle.
Unit: `src/lib/savedVehicles.test.ts`

**ACCOUNT-16.** Delete a saved vehicle that is not current, then try to delete the current one, including when it is the only vehicle. **Expect:** Delete is a trash icon and asks first. Cancel leaves it. Confirm removes a non-current vehicle from the list, from Reserve a spot, and from Find Parking. The row stays in the database. A reservation that already used it keeps its plate and vehicle type. Deleting the current vehicle opens a pop-up titled Cannot delete current vehicle and says to mark another vehicle as current before deleting it. The pop-up does not list the other vehicles. The only vehicle cannot be deleted.

**ACCOUNT-19.** As a guest, open Saved vehicles after saving a vehicle on Find Parking. Add another, edit the first, mark the new one current, and delete one. **Expect:** the list is the vehicles kept on this device, with no sign-in line. New vehicle adds one. Save vehicle has space below it. The pencil opens Edit vehicle with the name, type, and plate filled in, and saving changes that vehicle. Mark as current and delete follow the same rules as a signed-in driver, and the only vehicle cannot be deleted. Find Parking lists the same vehicles.
Unit: `src/lib/guestVehicle.test.ts`

**ACCOUNT-07.** On Shortcuts, hold a row and drag it, then delete one. **Expect:** the order changes. Delete asks first. The sidebar shows the first three.
Unit: `src/lib/shortcuts.test.ts`

**ACCOUNT-08.** Open Privacy Policy while signed out. **Expect:** the page is public. Back with no history returns to Find Parking.
Unit: `src/lib/privacyPolicy.test.ts`

**ACCOUNT-09.** Send Contact Us as a guest, twice, with a category, a message, and up to five images. Leave the reply contact empty, then send one with an email or a phone. **Expect:** Issue, Feedback, Suggestion, and Inquiry are the categories. A message is required. More than five images is refused. A reply contact is optional and, when present, must be an email or a phone. The second guest submission is treated as the same sender.
Unit: `src/lib/contact.test.ts`

**ACCOUNT-10.** Open Privacy Policy and read the Advertising section. **Expect:** it says the Android app shows banner ads and a native ad from Google AdMob and the website shows custom image ads, lists the advertising ID, IP address, device and usage information and approximate location, explains how to reset the advertising ID or opt out in Android settings, and links to Google's partner-sites and ads policies. 'Last updated' reads December 29, 2026.
Unit: `src/lib/privacyPolicy.test.ts`

**ACCOUNT-11.** 🟧 On Sign in, tap **Forgot password?**, then send a reset link to a team email that has an account, and again to an email with no account. **Expect:** the link shows only in sign-in mode. Both sends show the same 'If an account uses … we've sent it a link …' message (with the Google hint). A bad email is refused. Sending many quickly shows 'Too many reset emails …'. **Back to sign in** returns to the form.
Unit: `src/lib/passwordReset.test.ts`

**ACCOUNT-18.** Send a reset link, then send another before 3 minutes are up, including after leaving Forgot password and opening it again. **Expect:** the second tap does not send and says to wait before requesting another link. After 3 minutes a new link can be sent. A request that fails to send does not start the wait.
Unit: `src/lib/passwordReset.test.ts`

**ACCOUNT-12.** 🟧 Open the reset email on the same device (app request: the phone with the app; web request: the same browser). **Expect:** Reset password opens ('Checking your reset link…', then 'Choose a new password', 'For <email>'). Mismatched or short passwords are refused. **Save password** shows 'Password updated. You are signed in.' and opens Find Parking. Sign out, then sign in with the new password: it works; the old one does not.

**ACCOUNT-13.** 🟧 Open the same reset link again, and open one older than an hour. **Expect:** 'This reset link has expired or was already used. Request a new one.' and **Request a new link** opens sign-in on Forgot password. Opening a web-requested link in another browser says to use the same device and browser.

**ACCOUNT-14.** 🟧 Request a reset for a Google-only account, open the link, and save a password. **Expect:** that email can now sign in with email + password, and Continue with Google still opens the same account. With another account signed in on the device before opening the link, it is still listed on Accounts.

**ACCOUNT-15.** Choose List your parking space, or + Add a listing, with an email account that has not verified, then with Google. **Expect:** the email account opens Verify email, addressed to that account's email, and Send verification email asks them to open the link on this device. Opening the link continues to listing setup. Google goes straight to listing setup. An account with no email is told to sign in with email or Google. Signing in does not require the link.
Unit: `src/lib/listingEmail.test.ts`

**ACCOUNT-17.** Reset and verification mail use the saved sender. **Expect:** the message comes from the address on the email delivery row (Gmail SMTP on staging). The Send Email hook is connected, so a non-team address can receive it. Sending many quickly still hits the Auth email rate limit.
Unit: `supabase/functions/send-email/lib.test.ts`

## Admin

**ADMIN-01.** Open the Verification Queue. **Expect:** listings waiting for verification are listed, each as Hidden or Published, and Unverified. The operator name is not shown. Open shows the public page. An unpublished listing can still be opened by the admin.

**ADMIN-02.** Publish a hidden listing without verifying it. **Expect:** it becomes visible in search. Listing details and the results sheet do not show Unverified. It remains in the queue. The operator is notified.

**ADMIN-03.** Verify a listing, then reject another with a reason. **Expect:** verify marks it Verified and publishes it, and removes it from the queue. Reject hides it and notifies the operator. Only the button that was pressed shows a loading state.

**ADMIN-04.** On Moderation, resolve a report, hide the reported listing or review, and dismiss a report. **Expect:** each action completes and the queue updates.

**ADMIN-05.** Open a Contact Us message that has images, delete the message, then delete the images first and delete the message again. **Expect:** the first delete is refused until the images are cleared. The second delete removes the message.
Unit: `src/lib/contact.test.ts`

**ADMIN-06.** On Push notifications, turn one type off and another on. **Expect:** each type has its own switch. Off skips only that phone push.
Unit: `supabase/functions/send-push/lib.test.ts`

**ADMIN-07.** As an admin, open System Settings and save a search radius limit. **Expect:** a whole number of kilometres from 1 to 500 is saved. The field starts at the current limit, 50 by default. Someone who is not an admin does not see System settings in the sidebar.

**ADMIN-08.** On System Settings, read the default map center, tap Edit, move the pin, and save. **Expect:** the settings screen shows the place name of the saved coordinates. Edit opens a map. Saving that pin changes the center, and the place name updates. Clear removes it. When location access is denied, Find Parking opens the map on the saved place and does not search. With nothing saved, that map stays on the Philippines.
Unit: `src/lib/defaultMapCenter.test.ts`
Unit: `src/lib/distance.test.ts`, `src/lib/sidebar.test.ts`

**ADMIN-10.** On System Settings, turn Refresh when the map moves on, change Search stays valid, then turn the switch off. **Expect:** the switch starts off and the time starts at 5 minutes. A whole number from 1 to 120 minutes is saved. On makes Find Parking search after the map settles outside the last search. A move inside that search does not search again until the search is older than the saved time. The distance slider is hidden, and the list and pins show only listings inside the visible map. The radius limit, its notice, and Search this area stay off. Off restores the current search and the distance slider.
Unit: `src/lib/searchOnMove.test.ts`

**ADMIN-11.** On System Settings, read Backend environment, then set it to staging and back to production. **Expect:** the value starts at production. The choice is production or staging. On a development or preview build, a warning stays under the header while the value is production or has not been set. It does not scroll with the page, and the page body starts below it. The warning is hidden when the value is staging, and a production build does not show it.
Unit: `src/lib/backendEnvironment.test.ts`

**ADMIN-12.** On System Settings, open Payment Options, tap **+ Add**, fill Type, Account Name, Account No, and QR Code, and submit. **Expect:** every field is required. Type is GCash or Maya. Account No accepts digits. After submit, System Settings lists the new option with those fields and a small QR thumbnail. Tapping the thumbnail opens it fullscreen. Edit updates the option. Delete asks for confirmation, then removes it.
Unit: `src/lib/paymentOptions.test.ts`

**ADMIN-13.** On System Settings, look at the affiliate link, tap **Edit**, save a link, then tap **Edit** again and clear it. **Expect:** the saved link is read-only until Edit is chosen. The field accepts a link that starts with http:// or https://. Save stores it and the field goes back to read-only. The screen shows how many times the link was opened and the last time it was opened, or that it has not been opened yet. After a guest or driver opens the link, that count goes up. Clear empties the field, turns the link off, and returns to read-only. A bad link is refused and stays in edit mode.
Unit: `src/lib/affiliateLink.test.ts`

**ADMIN-14.** On System Settings, tap **Edit** under Custom Ads. Tap **Edit** beside the delay, change it, tap **Save**, then **+ Add**, fill Type, Image, and Link, leave Active on, and submit. Add a second ad of the same type and turn it Inactive. Switch the All, Banner, and Native tabs, edit the first ad, then delete it. **Expect:** Type is Banner or Native. Image and a link that starts with http:// or https:// are required. System Settings shows only the counts, such as Banner: 1 of 2 active and Native: 0 of 0 active, and has no **+ Add**. Custom Ads has Delay (milliseconds), All, Banner, and Native tabs, and **+ Add**. The delay field is read-only until **Edit**. The field and the Edit or Save button sit on one line. The delay is a whole number from 0 to 10000. The default is 1000. Save stores it and the field goes back to read-only. All lists every ad. Banner and Native list only that type. Each row shows type, Active or Inactive, link, and thumbnail. Edit updates the ad. Delete asks for confirmation, then removes it. The counts on System Settings change with those actions.
Unit: `src/lib/customAds.test.ts`

**ADMIN-09.** On System Settings, look at Activity logging, open it, turn one type off, then turn it back on. **Expect:** the screen shows how many of the types are on, such as 27 of 27 enabled, in the normal text style. The edit icon opens a sheet. The switches are in alphabetical order. Turning one off stops new rows of that type and removes it from the Recent Log activity menu. The other types stay in the menu and are still recorded. Turning it back on records it again and returns it to the menu. The count on System Settings changes with the switch.
Unit: `src/lib/activityLogging.test.ts`

## Ads

**ADS-01.** On an Android build, open Find Parking, a Location Details page, Notifications, Sessions, Availability (switch between the Sessions and Reservations tabs), the first-launch onboarding screens (the choice and both paths), Reserve a spot, Review details, Make Payment, Reservation Detail and Session as a driver and as staff, and Sessions and Reservations. **Expect:** a banner sits at the bottom of each screen, above the navigation bar. The banner is only as tall as the ad. There is no empty band under it. It covers no button: the results sheet, the ◎ button, Open Chat, the + button, Review details, Request reservation, Back, Submit, Pay, Cancel reservation, Apply payment, Add fee, Edit details, and End session stay above it. Lists, reservation pages, and session pages scroll to their end above the banner.

**ADS-02.** Open the same screens signed in as an admin. **Expect:** no banner and no blank strip at the bottom.
Unit: `src/lib/ads.test.ts`

**ADS-03.** Open sign-in, a chat thread, Check In, Edit details, Apply payment, Add fee, List Your Space, and Profile. **Expect:** no ads.

**ADS-04.** Open the screens from ADS-01 with no internet (or when no ad fills). **Expect:** the banner does not appear and leaves no gap; the screen looks as it did before ads.

**ADS-05.** Open the web app with an active custom Banner ad and an active custom Native ad. Repeat with two active Banner ads, with those ads Inactive, and signed in as an admin. **Expect:** the same screens as ADS-01 show the custom banner, 50 tall and as wide as the screen, after the saved delay. The default delay is 1000 milliseconds. When two Banner ads are active, one of them is chosen at random. The image is contained and keeps its aspect ratio. A tap opens the link in a new tab and records Custom ad clicked, with Banner or Native in the metadata. After Navigate, the spot question shows the custom native ad above the choices in a 140-tall slot, also after the saved delay. Inactive ads and an admin see no ads and no blank strip.
Unit: `src/lib/customAds.test.ts`

**ADS-06.** In a development build, check the banner. **Expect:** it is labeled "Test Ad". A release build requests the real Where To Park unit.
Unit: `src/lib/ads.test.ts`

## User activity logging and Admin Activity reports

**ACT-01.** Open a listing as a guest or signed-in user, tap Navigate, switch tabs, and reload within 10 minutes. **Expect:** `listing_view` is recorded once (second view within 10 minutes is deduplicated), `listing_navigate` and `listing_tab_view` are recorded, and direct client inserts to `user_activities` are blocked by RLS. On the website, Recent Log shows `web (and)` from an Android phone, `web (ios)` from an iPhone or iPad, and `web` from a computer. The Web platform filter includes those phone rows.
Unit: `src/lib/activity.test.ts`

**ACT-02.** Sign in as an admin and open Sidebar → Activity (`/admin/activity`). **Expect:** the date range starts on Today. Overview, Listings, and Recent Log tabs load with date range, platform, and "Exclude admins & listing staff" filters; tapping a listing opens `/admin/activity/[locationId]` with engagement counts, traffic sources, nav apps, and daily views/navigations. Non-admin accounts are denied both in UI and RPCs.
Unit: `src/lib/adminActivity.test.ts`

**ACT-03.** On Recent Log, open the activity type menu. **Expect:** several types can be on at once. Select all turns every type on. Deselect all turns every type off. The log stays as it was while the menu is open, then reloads when the menu closes. Deselect all leaves the log empty. A subset shows only those types. The menu scrolls when the list is taller than the screen. A type turned off in System Settings is not in the menu.
Unit: `src/lib/adminActivity.test.ts`

**ACT-04.** Install the Android or iOS app on a device that has not had it, and open it. **Expect:** Recent Log shows one App installed row for that device. Opening the app again does not add another. Updating an install that already had the app before this was recorded does not add a row. The website does not record an install.
Unit: `src/lib/appInstall.test.ts`

**ACT-04.** Open a listing's details as an admin, then as an owner or manager of that listing. **Expect:** an **Activities** tab appears after About. It lists that listing's logged activities, newest first, with Load more. The date range starts on Today. It has the same filters as the Activities screen: date range, platform, Exclude admins & listing staff, activity types (multi-select) and user kind. As a guest, a driver, an attendant (staff), or a manager of a different listing, the tab is not shown, and `listing_activity_feed` returns Permission denied for that listing.
Unit: `src/lib/detailTabs.test.ts`

**ACT-05.** On Recent Log, read the list under the Activity and User dropdowns. **Expect:** there is space below those dropdowns. The list shows how many events it contains, such as 12 events, or 1 event when there is one. Load more raises that count by the newly shown rows. An empty log reads 0 events.
Unit: `src/lib/adminActivity.test.ts`

**ACT-06.** On Recent Log, tap a signed-in person's name, then tap a guest name. **Expect:** the signed-in profile opens with the Activities tab selected. Profile shows their photo, display name, and account type. The guest profile opens the same way and shows Guest plus the device id. Activities lists that actor's events, newest first, with the date range starting on Today. A person who is not an admin cannot open either profile, and `admin_user_profile`, `admin_user_activity_feed`, `admin_guest_profile`, and `admin_guest_activity_feed` return Permission denied.
Unit: `src/lib/adminActivity.test.ts`

**ACT-07.** On the website, tap an active custom Banner ad, then tap an active custom Native ad. **Expect:** Recent Log records Custom ad clicked for each tap. The Banner row shows Banner, and the Native row shows Native. Turning Custom ad clicked off in System Settings stops new rows of that type.
Unit: `src/lib/activity.test.ts`

**ACT-08.** On Overview, look at the cards and By activity type, then tap the pin on two activity types, then tap the unpin button on one of those cards. Reload the page. **Expect:** each pin sits on the far right of the type row. Recent Log has no pins. By activity type stays in count order, and a pinned type stays in that list. Each pinned type shows as a card above that list, with an unpin button, and its list pin is blue. The other pins stay grey. The unpin button on a card removes that card and turns its list pin grey. The remaining pinned type still has a card after the reload. The pinned types stay on that device and are not saved on the server. Active users / devices stays as its own card.
Unit: `src/lib/activityTypePins.test.ts`

