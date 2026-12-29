# Feature status

**As of 17 Dec 2026.** Planned features, and whether each one is in the app.

Add a row when a feature is planned. Status:

- 🟢 — in the app today. What it does is in [implemented.md](implemented.md).
- 🟡 — some of it is in the app.
- 🔴 — planned, not built.

Do not delete a row when it ships. Change its status. [spec.md](spec.md) is the design history, including behavior that was later revised. Checks are in [test-cases.md](test-cases.md).

## Next Priorities

| Status | Feature                                                        |
| ------ | -------------------------------------------------------------- |
| 🔴     | iOS release                                                    |
| 🔴     | Online checkout (PayMongo, GCash), webhooks, and payouts       |
| 🔴     | Interstitial ads                                               |
| 🔴     | Staff rate a driver from a session                             |
| 🔴     | Shift cash summary per staff                                   |

## Search and map

| Status | Feature                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | Find Parking map and results sheet, no sign-in required. The first search uses the device location once a vehicle is selected, and does not run until then or fall back to another place. Before any search, the results sheet is minimized and says to search for a location or move the map and select "Search this area". The map ends just under the minimized sheet so the centre cursor sits in the visible map                                                                                                                                                                                              |
| 🟢     | Sheet heights Minimized and Normal. Normal covers 58.5% of the search screen. Maximized is turned off for now. Every parking search minimizes the sheet, including the device location and Search this area. A filter or sort change leaves it. Minimized replaces the drag bar with a double up arrow and "more details". Handle tap cycles Minimized and Normal. Dragging the handle still moves the sheet after the results list is scrolled. At Normal the results list scrolls, and dragging the list does not move the sheet |
| 🟢     | Place search (Photon). Choosing a suggestion closes the keyboard, minimizes the results sheet, zooms so the farthest corner is 1.5 km from that place, and searches only that 1.5 km. A smaller configured search limit wins. The map stays at that view. The ◎ button does not search until Search this area. Typing suggestions float over Search this area, and stay behind the results sheet. The field stays focused while typing, and blurs when a suggestion is picked, the keyboard closes, or the tap is outside the field. When it is not focused, the field is a circle showing only the search icon. Tapping that circle focuses the field and opens the full box. The pin picker's search stays the full box. When location access is denied, tapping ◎ shows an alert with Open settings for the app's location access. The search field is fully opaque while focused and 0.9 while it is the circle. The current-location button is partly see-through                                                                                                                                                                                                                                                        |
| 🟢     | 🟧 Recent location searches: the last 3 places picked from the suggestions are kept on the device and shown below the empty, focused location search field (Find Parking and the pin picker's address search) |
| 🟢     | Distance slider maximum is the configured search limit (50 km until an admin changes it). Every search uses that limit, whatever the map shows. When the visible map is smaller, the slider moves to that area and the list and pins show only results inside it. A wider map leaves the slider at the limit, zooms in so the visible map is that limit, and shows a toast that the search was limited to that distance. The Within label and the thumb follow the finger. The list and pins update after the slider stays on a value for a moment, and as soon as it is released. Filters and sort keep the chosen distance. While Refresh when the map moves is on, the slider is hidden and the list and pins show only listings inside the visible map |
| 🟢     | Opening zoom 13.25                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 🟢     | Filters: rate type, Reservations allowed, EV chargers, Free parking, Show Full last. The vehicle type filter is gone. A driver, signed in or a guest, picks a saved vehicle from the first filter on the results sheet. That control uses white text on a blue background and stays first. It shows the vehicle's type icon and name, and search uses that vehicle's type. A rate type other than All, and Reservations allowed, Free parking, EV chargers, or Show Full when on, move ahead of the filters still at their default and use that same selected style. Edit vehicles, with a pencil icon, in that menu opens Saved vehicles. A guest's vehicle stays on this device. With none saved, a form titled Select your vehicle type stays open until a name and a type are saved, and the search waits until then. The type choices come first, with no Vehicle type label, and the name is below them. The name starts as Car 1 for Car, and follows the type, such as Truck 1, until the name is edited. A name already used is skipped. Add plate number reveals an optional plate number. The form button is Find Parking. A guest also sees a horizontal divider under Find Parking, with or in the middle of that line, then Sign in to load your saved vehicles. Sign in opens the login page. After sign-in, Find Parking loads that account's vehicles. Full listings stay hidden until Show Full is on. Scrolling the results moves the filters, the distance slider, Sort by, and the distance note with the list. A read-only summary fades in once the bottom of that block passes the bottom of the summary, and fades out as the block scrolls back |
| 🟢     | 🟧 Time-aware search (migration 0126): search rates follow the current Asia/Manila date/time (dated > day-of-week > area/vehicle > default, plus active overnight fee); listings outside business hours are hidden by default with an **Include closed** filter chip (grey `Closed` badge, `closed=1` share link, 0 spots counted) |
| 🟢     | 🟧 EV chargers (PAD-9): EV Charging switch on List Your Space and Edit listing, ⚡ filter chip and share-link `ev`, ⚡ EV badge on result cards and Listing details                                                                                                                                                                                                                                                                |
| 🔴     | 🟧 EV icon on map pins (suggested; pins are images, so it needs new pin artwork)                                                                                                                                                                                                                                                                                                                                                   |
| 🟢     | Sort by distance, price, rating, eta, and open spots                                                                                                                                                                                                                                                                                                                                                                               |
| 🟢     | Pins are blue with white text, verified or not, and show free spots, or P when free spots are not tracked. A full listing keeps the grey pin. Rows show the base rate in a green box, with follow-on rate info after it, and free spots, distance, and travel time on the next line. Each row has a camera-focus icon with a map pin, which puts that listing on the map centre zoomed to a 0.5 km radius and leaves the sheet where it is. That move does not refresh the search, and the list stays as it is. A result row does not show the listing address. An empty search says to update the filters or update the search area, and hides Sort by and the distance and travel time note. A free listing's price reads Free. Drive-time ETAs fall back to a straight-line estimate                                                                                                                             |
| 🟢     | Clusters sum the free spots inside them. A listing that does not track spots counts as zero and the number ends with +. Several of those listings count as one less than how many there are. The results sheet uses the same total. Tapping a cluster animates it into the pins and smaller clusters inside it. The map zooms only far enough that every piece stays on the visible map |
| 🟢     | Live availability refresh keeps the camera and the sheet where they are                                                                                                                                                                                                                                                                                                                                                            |
| 🟢     | After a new area search, the map zooms out around the search centre only when a result pin is off screen. A place chosen from the suggestions stays at its 1.5 km view                                                                                                                                                                                                                                                                                                                           |
| 🟢     | After the first map pin, result card, or Navigate tap, a later one of those taps can open the affiliate link for a guest, driver, or operator. Admins never open it. A listing tap still opens the listing. A Navigate tap that opens the affiliate link leaves maps for a later Navigate tap. The cooldown defaults to 5 minutes and can be changed in the database |
| 🟢     | Each result row has a navigate icon, using the maps app chosen on Profile. Coming back afterwards asks once "Did you get a spot at {listing name}?" with Yes, It was full, and I didn't go. The question is forgotten as soon as it appears, so another return does not ask again until the next Navigate. Yes and It was full are saved with the user or guest, the listing, the time, and the answer, and that listing's last-updated time becomes the current time. I didn't go is left unsaved. Every answer is logged as one Spot check activity, with the choice in the metadata. On Android, the Play Store rating prompt titled "Yey! Aren't we awesome? 😁" appears after the first Yes. Each of five stars opens the listing. Remind me later waits 1 day and asks again only after another Yes |
| 🟢     | Returning from Listing details keeps the camera, results, filters, sort, and sheet position                                                                                                                                                                                                                                                                                                                                        |
| 🟢     | Android hardware back on Find Parking, with nothing to go back to: Maximized is turned off. Minimized or Normal uses "Press back again to close the app"                                                                                                                                                                                                                                                                       |
| 🟢     | 🟧 Bug fix: the map shows the Philippines while there is no location yet, location is off, or location is denied and no default center is saved. When location access is denied and a default center is saved in System Settings, the map opens there and no search runs                                                                                                                                                             |
| 🟢     | 🟧 Share a search: Share on the results sheet sends a link with the place, distance, filters and sort. The link reruns that search on the website or in the Android app                                                                                                                                                                                                                                                            |
| 🟢     | 🟧 Search page SEO on the web: title and description from the place, canonical, Open Graph and Twitter tags. Site-wide defaults in the served HTML; the place-based tags are set in the browser                                                                                                                                                                                                                                    |
| 🟢     | 🟧 Crawling and link previews: robots.txt, sitemap.xml with popular places and listing areas (generated at deploy), branded share image, Search Console verification tag set (Nov 22)                                                                                                                                                                                                                                              |
| 🔴     | In-app turn-by-turn navigation                                                                                                                                                                                                                                                                                                                                                                                                     |

## Listing details

| Status | Feature                                                                                                           |
| ------ | ----------------------------------------------------------------------------------------------------------------- |
| 🟢     | Rates, Reviews, Photos, and About. Rates is first and selected. About is last. Admins and the listing's owners/managers also get an Activities tab after About (0127) |
| 🟢     | A verified listing shows a blue circle with a white check on the same line as the name, on Listing details and the results sheet. Unverified is not shown. Available has a green background. Under the name: free spots with the last-updated time and See rates, then distance and estimated travel time, then hours, then Overnight Allowed (7PM-6:30AM) when overnight is on, then the rating, then viewers. See rates selects the Rates tab. Overnight Allowed is left out when overnight is off. Address and who listed it are on About. The header does not list the areas |
| 🟢     | Photo strip and full-screen viewer. Review photos are tagged "From a review". Owners and managers add listing photos, drag them into order, and delete one from an overlay button after confirming. Adding a photo uses the system picker. On Android the app does not ask for access to all photos or videos |
| 🟢     | Free parking shows Free parking instead of rates and hides overnight                                              |
| 🟢     | Reserve a spot, an outline button under Navigate, only when the listing allows requests                         |
| 🟢     | Navigate, with an icon, and Open Chat sit in the header. Navigate opens the chosen maps app at the pin. Coming back asks whether they got a spot, the same question as on a result row |
| 🟢     | Report listing at the bottom of the tabs for a signed-in driver. Hidden from the listing's owner, managers, and staff. The form opens in a sheet |
| 🟢     | Signed-in drivers write a review with stars, text, and up to 5 photos, and can report a review                    |
| 🟢     | Add shortcut, reorder, and delete. Guest shortcuts can merge into the account on sign-in                          |
| 🟢     | 🟧 Share a listing: Share on Listing details sends `https://parkaboo.expo.app/location/<id>`. The link opens that listing on the website or in the installed Android app (App Links; `/location` already claimed). Invalid or missing ids show Listing not found |
| 🟢     | Allow overnight is on List Your Space (Rates step) and Edit listing, hidden while Free parking is on. Turning it on shows start, end, and price under the switch. Start and end use the system time picker and show as a 12-hour clock. Save checks them (price greater than 0, times differ, window may cross midnight) and shows them as text. A pencil opens them again. Next, and Save changes, stay put until that save. The listing save stores it. Listing details shows an Overnight fee card when it is on, with the hours under the amount, and does not show the switch |
| 🔴     | Operator's public reply on a review                                                                               |
| 🔴     | "Booked via app" on a review tied to a finished stay                                                              |
| 🔴     | Staff rate a driver from a session                                                                                |

## Reservations

| Status | Feature                                                                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | Driver requests a spot: the header is the listing name and the page heading is Reserve a spot. Vehicle and Schedule group their fields. ASAP is checked by default. A saved vehicle with no plate shows a note under the vehicle preview. Rate and Reservation fee use the same heading style, with the fee below the rate. The rate amount is in parentheses after the rate name. The fee amount is followed by (paid before check-in). Review details labels Location and Vehicle, puts the fee below Rate, bolds the labels, and leaves a gap between the two buttons. The fee note starts with PLEASE READ, says the fee is non-refundable, names the listing validity for arrival after the fee is confirmed, and says a late arrival forfeits the fee. A checkbox under the note must be ticked before Request reservation turns on |
| 🟢     | Operator note for drivers, only while reservation requests are on. After a request it is an alert, and it is posted in the listing chat        |
| 🟢     | Reservation fee, unpaid window, validity, Require end, and skip approval, only while reservation requests are on. Free parking cannot take requests |
| 🟢     | The stay goes to Main when that area accepts the vehicle, otherwise the next area that does                                                    |
| 🟢     | Driver Sessions sections: waiting, approved for payment, payment submitted, ready to check in, active, previous, rejected, cancelled           |
| 🟢     | While waiting, the driver can edit or cancel. Before check-in, the driver can cancel. Cancel reservation is a danger outline button at the bottom of the stack and asks for confirmation. After payment, the fee is non-refundable |
| 🟢     | Staff Approve for payment, or reject with slide-to-confirm. Approve for payment asks for confirmation first. They can change the area. They cannot edit vehicle, plate, times, or rate |
| 🟢     | A waiting reservation has no Cancel, Apply payment, or Add fee until it is approved. After the driver pays the reservation fee, staff cannot cancel. Apply payment stays hidden until convert |
| 🟢     | After approval, or at once when skip approval is on, the driver pays and attaches proof. Reservation Detail and Make Payment show a countdown until the unpaid reservation is cancelled. The clock turns orange under one minute and red under 10 seconds. Make Payment shows Amount to pay at the top, Instructions, then a centered Attach proof of payment button at 80% of full width, then Submit, then Payment Options. When that countdown reaches zero, only Amount to pay and a note that the payment window has expired remain. Choosing a receipt photo uses the system picker and skips the crop step. On Android the app does not ask for access to all photos or videos. The uploaded receipt is centered, with icon buttons to change or remove it. A download icon under each QR thumbnail saves the code. On Android 13 and newer, saving the QR does not ask for access to all photos. Staff confirm or reject the payment. If they do neither, the payment is confirmed automatically within 5 minutes. Then Check in after a confirmation |
| 🟢     | A cancelled or auto-cancelled reservation cannot be paid. Check in of an auto-cancelled reservation needs a confirmed fee                   |
| 🟢     | After a request is sent, Back does not return to the Reserve a spot form                                                                   |
| 🟢     | Valid until is shown on Reservation info only while the stay is a reservation. Staff cannot edit it on that stay. When the driver status is Ready to check in, Reservation Detail counts down the time left to check in |
| 🟢     | Reservation Detail and Session show Amount due, Status, Computation, stay info, Customer Info, and action buttons in that order. The Amount due amount is shown twice as large. While the stay is still a reservation, a note under Amount due says the parking fee will be added upon check-in. The action buttons have no card or Actions heading. Status is bold, color-coded, and has no date, with any stay instruction under it. While a reservation is For approval, the driver sees that the fee can be paid once the operator has approved it. Staff see that the driver will have 5 minutes to submit a payment, and once they do, staff will have 5 minutes to confirm or reject it, or it will be automatically confirmed and the driver will be allowed to check in. Stay info keeps area for owner and staff. Customer Info shows the profile photo or a default user icon with the name, vehicle type with its icon, and plate. Computation lists the reservation fee under Other fees, and a payment with a photo has see proof. Parking fee starts collapsed; tapping it shows Applied rate first, with the rate name and the actual rate, then the calculation. Reservation Computation uses that same layout. A reservation with no End shows Parking fee ₱0; tapping it shows Applied rate. Other fees is hidden when there are none, and otherwise starts expanded; tapping it hides or shows the fee lines. When there is at least one payment, Paid starts collapsed; tapping it hides or shows the payment lines. A started stay with no End shows (running) under Amount due and next to Parking fee. Pull down to refresh the stay |
| 🟢     | Unpaid reservations and reservations past Valid until cancel automatically. The driver is reminded 5 minutes before each deadline. Approval for payment sends one notification, and a short unpaid window includes that reminder in the same notice. Check-in reminders, check-in notices, and Valid until cancel notices say check in |
| 🟢     | Reservation fee and a hold that expires                                                                                                        |
| 🔴     | Automatic no-show release                                                                                                                      |

## Pricing

| Status | Feature                                                                                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | One price function, `price_stay`, for session quotes, reservation quotes, walk-in quotes, and the Rates preview                                                                                   |
| 🟢     | Hourly, daily, flat then hourly, and monthly. Monthly prices a stay only when that rate is chosen. A whole peso omits .00. An open stay bills at least 1 hour, 1 day, or 1 month                 |
| 🟢     | 🟧 Every rate except the default belongs to one area and inherits its vehicle types. Pricing uses the session's area rates, then the default                                                      |
| 🟢     | 🟧 Rates screen: default on top, then each area's rates. A single area has no extra Rates heading or vehicle line. Add rate is under the list with a plus icon. Price preview is at the bottom, in a bottom sheet with Close on the right of the title and an area choice. The listing name is not shown. Edit is a pencil. Hide archived is not shown. Errors are alerts |
| 🟢     | 🟧 Location details group rates by area when a listing has 2+ areas; search counts any area's rates that take the vehicle                                                                         |
| 🟢     | 🟧 Deleting an area is a soft delete (area and its rates); blocked while the area has open sessions or reservations. Deleted areas are hidden everywhere, history keeps them, names can be reused |
| 🟢     | A rate can be limited to days and dates. 🟧 Its vehicle types are its area's (no Vehicle field on the rate form). New rate and Edit rate do not show the listing name or an Applies to sessions line. Errors on those screens are alerts. Each billed hour uses the rate in effect then |
| 🟢     | A new paid listing has no default rate. Free parking still creates a Free rate. An existing default stays applicable and cannot be deleted, and is left off Listing details and Rates once every area has its own rate. 🟧 Set as default is gone (PAD-6); edit the default itself |
| 🟢     | Deactivate, activate, archive, and restore. Deactivating a rate that is in use moves those hours onto the rates in effect                                                                         |
| 🟢     | Overnight is a listing setting: one fee per night, including a window that crosses midnight. A monthly stay is unchanged                                                                          |
| 🟢     | Free parking prices a stay at ₱0. The rate list stays available                                                                                                                                   |

## Sessions and money

| Status | Feature                                                                                                                            |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | Walk-in check-in: area, vehicle, plate, start, optional end, Automatic or a chosen rate, price before save                         |
| 🟢     | One open session per plate per listing                                                                                             |
| 🟢     | A full area, or an area switched to Full, still accepts a session after staff confirm                                              |
| 🟢     | 🟧 Edit details on an open walk-in, below Apply payment and Add fee. A reservation is not edited there                              |
| 🟢     | 🟧 Open Chat on the staff Session page only for sessions booked by a driver, not walk-ins                                          |
| 🟢     | Apply payment (cash or another method) against the balance                                                                         |
| 🟢     | 🟧 Add fee: tap a saved preset to apply it, or + for a custom fee in a sheet. Remove an additional fee while the session is open   |
| 🟢     | 🟧 App-wide success confirmations use one toast: top of the screen, below the header, red-orange, yellow, or green background, ~3s |
| 🟢     | End session. A remaining balance can be paid or waived with a reason. Staff can waive only when the listing allows it              |
| 🟢     | Refund an overpaid ended session, or a cancelled reservation that was already paid. The reservation fee stays non-refundable       |
| 🟢     | Overdue notification when a scheduled end passes                                                                                   |
| 🔴     | Shift cash summary per staff                                                                                                       |
| 🔴     | A QR code for a session, and a scan that opens that session                                                                        |
| 🔴     | Online checkout (PayMongo, GCash), webhooks, and payouts                                                                           |

## Availability and areas

| Status | Feature                                                                                                                                   |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | Every listing has a Main area. It cannot be renamed or deleted. Adding an area starts from + New area, and the name form opens in a sheet. The listing name is not shown |
| 🟢     | An area can monitor a spot count and can limit vehicle types. No types selected means every type                                          |
| 🟢     | The Area screen lists the rates assigned to it. Edit opens Area rates to select an existing rate or add one with the List Your Space rate form. Saving the area requires a rate on every day, except Free parking. Closing the area asks first only after a change. A rate assigned to an area cannot be deactivated or archived from Rates, and the refusal is an alert that names the area. A rate that is not selected is not archived |
| 🟢     | Free spots are total minus started open sessions, minus Reserved, minus Unavailable, 🟧 plus the manual Free Spots −/+ adjustment, and never below zero (may be above the total)                                 |
| 🟢     | The Full switch makes drivers see zero spots. A listing is full only when every relevant area is full                                     |
| 🟢     | A future reservation does not take a spot until it starts                                                                                 |
| 🟢     | Availability is per area, with Sessions and Reservations tabs and a plate filter on each. Cards do not show the listing name |
| 🟢     | 🟧 Availability 'Free Spots' (was 'Available Spaces') shows the number only, with − and + buttons that save straight away; − stops at 0, + may go above the total |
| 🟢     | Available slots editor sets Reserved and Unavailable for the area. They are not named bays                                                |
| 🔴     | Named spots (slots mode): each bay available, occupied, Reserved, or Unavailable, with size limits                                        |
| 🔴     | Search that hides a listing when the vehicle is taller or wider than the spot                                                             |

## Listing management

| Status | Feature                                                                                                                                                                                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | 🟧 After submitting List Your Space, the app opens Availability for the new listing (not Location details); Back does not return to the form                                                                                                                                 |
| 🟢     | List Your Space: name, pin, optional address filled from the pin, Commercial, Residential, or Public, a Rules field, business hours in 12-hour form, an Areas step (Main, plus more; name, vehicles, track capacity and total when tracked; a trash icon removes an extra area; Add area shows a plus icon; at least one area), a Rates step (the Edit rate sheet opens the first time with Regular Rate, every day selected and no amounts, and that rate is added only when saved; a later visit does not open it or add areas, more rates edited one at a time, Next moves through the amount fields and the focused field stays above the keyboard, days required, delete asks first, every area covered every day with one line per area, read-only Days and Area labels, free parking with space under it, Add rate with a plus icon), photos (a plus icon on Add photos, a trash icon over each photo, no Cover label), reservation requests. Allowed vehicles are not on step 1. Track capacity and total capacity are not on the Rates step. A missing or invalid field is outlined and the form moves to it. Back asks before the form closes. Flat then hourly is the default rate, listed first. Each step opens at the top. The review does not show the pin or its coordinates. The button is Submit for review. Track capacity starts off. Off hides the field, keeps the number, and leaves it off the review |
| 🟢     | Guests see List your parking space. Choosing it asks them to sign in or create an account, then opens listing setup                                                                                                                                                          |
| 🟢     | Adding a listing requires a verified email. Google counts. An email account opens a link sent to that address. Sign-in does not require it                                                                                                                                   |
| 🟢     | A new listing stays hidden until an admin publishes it. An admin adding a listing sees Mark as verified, then Publish now. Both start off. With Publish now on, the button reads Publish now                                                                                |
| 🟢     | Edit listing, including restore saved pin, the free-parking switch, and Allow overnight (hidden while free parking is on). Photos are changed on Listing details. Back asks before the form closes. A successful save closes the form. The reservation switch and driver note save and load again while the listing is hidden. Track capacity is set per area on Areas (🟧 not on Rates or New/Edit rate) |
| 🟢     | Choosing a listing on My listings opens Availability. A hamburger to the right of the listing name opens the listing menu                                                                                                                                                                               |
| 🟢     | Hub for owners and managers: Sessions and Reservations, View listing, areas, rates, fee presets, staff, Messages, then Edit details. Each button has an icon. A free listing hides fee presets                                                                                                          |
| 🟢     | Staff hub: Sessions and Reservations, View listing, and Messages, each with an icon                                                                                                                                                                                                                     |
| 🟢     | Sessions and Reservations on the listing menu lists that listing's sessions and reservations, including ended and cancelled ones. Show active only hides the inactive stays. Cards do not show the listing name. Sessions and Reservations are separate tabs, each with its own plate filter. When reservation requests are off, the Reservations tab shows a centered note under the tabs that this listing is not accepting reservations. Show active only and the plate filter appear on that tab only when the listing has a recorded reservation. No reservations is not shown while requests are off |
| 🟢     | Delete listing by sliding to confirm. Refused while a session is still open                                                                                                                                                                                                  |
| 🟢     | Fee presets. + New preset opens the form in a sheet. Edit uses the same sheet. The listing name is not shown                                                                                                                                                                 |
| 🟢     | Staff invite by email or phone, from + Invite staff, in a sheet. The screen does not say whether the account exists, and it does not show the listing name. Accept or decline. Resend waits three minutes                                                                    |
| 🔴     | Moving the pin sets the listing back to Unverified                                                                                                                                                                                                                           |

## Chat and notifications

| Status | Feature                                                                                 |
| ------ | --------------------------------------------------------------------------------------- |
| 🟢     | Inbox and one thread per listing and driver. Text and photos                            |
| 🟢     | Notifications open the related screen. A staff invite can be accepted or declined there |
| 🟢     | Android push through Expo and FCM. Tapping a push opens the same screen as the list     |
| 🟢     | A new chat message is a push only, with no in-app notification row                      |
| 🟢     | Admins can turn each push type off without stopping the in-app notification             |
| 🔴     | Session events shown inside the chat (started, ended, payment, fee, waiver)             |
| 🔴     | Report a chat message, and hide one from the admin queue                                |

## Account

| Status | Feature                                                                                                                                                                   |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | Email and password sign-in and create account. Continue with Google uses the Google logo on a white button. A failed Google sign-in shows the error on the signing-in screen, with Back to sign in. A successful one leaves that screen. Phone sign-in is off unless the flag is on |
| 🟢     | 🟧 Forgot password: reset link by email, set a new password (PAD-8). Same answer for unknown emails. Another link waits 3 minutes |
| 🟡     | 🟧 Reset and verification emails: the sender is one database row, currently Gmail SMTP. The row is on and the Send Email hook is connected on staging. The Auth email rate limit still caps how many go out. Production setup is in email-delivery.md |
| 🟢     | 🟧 First-launch onboarding with two paths (PAD-20): choice screen, 3 driver and 3 owner screens, Skip, location priming, shown once per device on Android and web. Not built: a way to see it again (dropped) |
| 🟢     | Accounts saved on this device: switch, add, sign out one, continue as a guest. Add account has no second note under the logo |
| 🟢     | Profile name, photo, and maps app. The photo is used in chat and reviews                                                                                                  |
| 🟢     | Saved vehicles: name, type, optional plate. A guest's vehicles stay on this device and can be added, edited, and deleted on this screen. Each row and each type choice shows the type icon. One is the current vehicle and stays at the top. New vehicle is at the bottom of the list and opens a sheet with a name starting at Car 1 for Car, which follows the type until the name is edited. Save vehicle has space below it, and the focused field stays above the keyboard. The pencil edits a vehicle for a guest and for a signed-in driver. Mark as current is on the others. Delete is a trash icon. Deleting the current one says to mark another vehicle as current first, and the only vehicle cannot be deleted. Find Parking uses the current vehicle |
| 🟢     | Shortcuts                                                                                                                                                                 |
| 🟢     | Privacy Policy, public. Discloses AdMob ads and the advertising ID                                                                                                        |
| 🟢     | Contact Us for guests and signed-in people: Issue, Feedback, Suggestion, or Inquiry, a message, up to five images |
| 🟡     | Phone sign-in. The screen can show it when `PHONE_SIGN_IN_ENABLED` is on. It is off                                                                                       |
| 🟡     | Email verification. Required before adding a listing (Google counts; an email account opens a link). Not required to sign in                                              |
| 🔴     | Password reset                                                                                                                                                            |
| 🔴     | Vehicle height, width, and length on a saved vehicle                                                                                                                      |

## Links

| Status | Feature                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟡     | A link to the public site (the first host in `web-host.json`, today https://where-to-park.expo.app) opens the installed Android app on that page. Chrome can offer Open in the app. On Android, if the page stays in the browser, the site shows its own Open in the app prompt, which opens the app or the Play Store listing. Google sign-in on the website stays in the browser. iOS claims the same hosts; the Apple file waits on the Apple Team ID. Replacing the address is in eas-build.md |

## Admin

| Status | Feature                                                                                                     |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| 🟢     | Verification queue. Publish without verifying, verify (which also publishes), or reject with a reason       |
| 🟢     | Moderation: resolve, hide, or dismiss a report of a listing or a review                                     |
| 🟢     | Contact messages: open, mark resolved or open, delete. Images must be cleared before the message is deleted |
| 🟢     | One switch per push type                                                                                    |
| 🟢     | System Settings, admins only: Payment Options for GCash and Maya, with Add, Edit, and Delete. The search radius limit, refresh when the map moves, the default map center, and activity logging. The center shows its place name. Edit opens a map to move it. Refresh when the map moves is off until an admin turns it on. A search stays valid for 5 minutes unless that time is changed. A move inside the previous search area does not search again until then. The distance slider is hidden while the mode is on, and the list and pins show only listings inside the visible map. That search leaves the map where the move settled. Backend environment is production or staging, and defaults to production. A development or preview build shows a warning under the header when that value is production or has not been set. The page body starts below it. Activity logging shows how many types are on, in the normal text style, with an edit icon that opens a sheet of switches in alphabetical order. Every type is recorded until its switch is turned off. The affiliate link is read-only until Edit is chosen, then it can be saved or cleared, and after a save it goes back to read-only. The screen shows how many times it was opened and the last time it was opened. Each open by a guest, driver, or operator raises that count. Custom Ads shows how many Banner ads are active out of all Banner ads, and the same for Native. Edit opens the Custom Ads list. That list has a delay in milliseconds, All, Banner, and Native tabs, and + Add. The delay field is read-only until Edit. The field and the Edit or Save button sit on one line. The default delay is 1000. Each ad can be edited or deleted. Delete asks for confirmation. When more than one active ad of a type exists, the website picks one at random |

## Admin reports

Candidates for a Reports screen that only an admin can open. None of these are built. Each one is a date range, for the whole platform or one listing, that the admin can generate. Pick which ones to implement.

| Status | Feature                                                                                                                 |
| ------ | ----------------------------------------------------------------------------------------------------------------------- |
| 🔴     | Sessions: stays started and ended, walk-in or reservation, by listing, area, and vehicle type                           |
| 🔴     | Collections: payments collected by method, extra fees, waivers, refunds, and balances still open                        |
| 🔴     | Occupancy: how full each listing was over the period, and the busiest hours, from sessions and capacity                 |
| 🔴     | Reservations: requested, approved, rejected, cancelled, and no-show, by listing                                         |
| 🔴     | Listings: new, published, hidden, verified, unverified, and free or paid                                                |
| 🔴     | Reviews: new reviews and the average rating, by listing                                                                 |
| 🔴     | Moderation: driver reports of listings and reviews, still open or already handled                                       |
| 🔴     | Contact messages: Issue, Feedback, and Suggestion, still open or already handled                                        |
| 🔴     | Accounts: new driver and operator accounts                                                                              |
| 🔴     | Operators: new operators, how many listings each has, published or hidden, and whether they had a session in the period |

## Operator reports

Candidates for a Reports screen for an owner or a manager, covering only that operator's listings. Staff do not get this screen. Reports sits in the sidebar after Sessions and Reservations, which follows My listings. Collections and Reservation earnings are built. The others are not. A shift cash summary for staff is already listed under Sessions and money.

| Status | Feature                                                                                                                                                                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🔴     | Sessions: stays started and ended on their listings, walk-in or reservation, by listing, area, and vehicle type                                                                                                                                                |
| 🟢     | Collections: a listing dropdown and a date-range dropdown. Custom dates use the system date picker. One payments total, collected, waivers, refunds, and balances still open now, for their listings. No split by payment method, and extra fees are not shown |
| 🟢     | Reservation earnings: collected reservation fees from their listings, in Pending Validation, Approved, Paid, and Invalid. Each tab shows the total potential payout with two decimal places. Fees are grouped by date. A card shows the listing, the plate with its vehicle type icon, the reservation fee in normal weight, and the payout with two decimal places. Platform fee defaults to 20% per listing. Tapping a fee opens payment details with the reservation, payment type, proof, and total paid |
| 🔴     | Admin review of collected reservation fees: mark Pending Validation as Approved or Invalid                                                                                                                                                                     |
| 🔴     | Payout of approved reservation fees to operators, after the platform charge                                                                                                                                                                                    |
| 🔴     | Operator wallet for paid-out reservation fees, and a withdraw request                                                                                                                                                                                          |
| 🔴     | Occupancy: how full each of their listings was, and the busiest hours                                                                                                                                                                                          |
| 🔴     | Reservations: requested, approved, rejected, cancelled, and no-show, for their listings                                                                                                                                                                        |
| 🔴     | Reviews: new reviews and the average rating, for their listings                                                                                                                                                                                                |
| 🔴     | Staff: check-ins, payments recorded, and sessions ended, per staff member, for their listings                                                                                                                                                                  |

## Ads

| Status | Feature                                                                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🟢     | AdMob banner at the bottom of Find Parking, Location details, Notifications, driver Sessions, Availability (both tabs), the first-launch onboarding screens, Reserve a spot, Review details, Make Payment, Reservation Detail and Session for the driver and for staff, and Sessions and Reservations. Only as tall as the ad, with the navigation-bar inset outside it. The last content stays above the ad. Android only; never for admins |
| 🟢     | A native ad above the choices on "Did you get a spot?". It takes no space until an ad loads. Android only; never for admins |
| 🟢     | On the web, an active custom Banner ad fills the same banner slots, and an active custom Native ad fills the native slot. The ad waits the saved delay before it renders. The default is 1000 milliseconds. When more than one active ad of that type exists, one is chosen at random. The image is contained in the AdMob dimensions for that type and keeps its aspect ratio. A tap opens the ad link in a new tab and records Custom ad clicked. Inactive ads stay hidden. Never for admins |
| 🔴     | Interstitial ads                                                                                                                                           |
| 🔴     | EU/UK consent form (Google UMP)                                                                                                                            |

## Later

| Status | Feature                                                                                                    |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| 🔴     | iOS release                                                                                                |
| 🔴     | Filipino language                                                                                          |
| 🔴     | Operator web dashboard                                                                                     |
| 🔴     | Occupancy reports and analytics. The candidate reports are listed under Admin reports and Operator reports |
| 🔴     | Gate or sensor integrations                                                                                |
| 🔴     | A second map provider (Google Maps) behind the current map                                                 |

## Unimplemented

### Search and map

- In-app turn-by-turn navigation

### Listing details

- Operator's public reply on a review
- "Booked via app" on a review tied to a finished stay
- Staff rate a driver from a session

### Reservations

- Reservation fee and a hold that expires
- Automatic no-show release

### Sessions and money

- Shift cash summary per staff
- A QR code for a session, and a scan that opens that session
- Online checkout (PayMongo, GCash), webhooks, and payouts

### Availability and areas

- Named spots (slots mode): each bay available, occupied, Reserved, or Unavailable, with size limits
- Search that hides a listing when the vehicle is taller or wider than the spot

### Listing management

- Moving the pin sets the listing back to Unverified

### Chat and notifications

- Session events shown inside the chat (started, ended, payment, fee, waiver)
- Report a chat message, and hide one from the admin queue

### Account

- Email verification before sign-in
- Password reset
- Vehicle height, width, and length on a saved vehicle

### Admin reports

- Sessions: stays started and ended, walk-in or reservation, by listing, area, and vehicle type
- Collections: payments collected by method, extra fees, waivers, refunds, and balances still open
- Occupancy: how full each listing was over the period, and the busiest hours, from sessions and capacity
- Reservations: requested, approved, rejected, cancelled, and no-show, by listing
- Listings: new, published, hidden, verified, unverified, and free or paid
- Reviews: new reviews and the average rating, by listing
- Moderation: driver reports of listings and reviews, still open or already handled
- Contact messages: Issue, Feedback, and Suggestion, still open or already handled
- Accounts: new driver and operator accounts
- Operators: new operators, how many listings each has, published or hidden, and whether they had a session in the period

### Operator reports

- Sessions: stays started and ended on their listings, walk-in or reservation, by listing, area, and vehicle type
- Occupancy: how full each of their listings was, and the busiest hours
- Reservations: requested, approved, rejected, cancelled, and no-show, for their listings
- Reviews: new reviews and the average rating, for their listings
- Staff: check-ins, payments recorded, and sessions ended, per staff member, for their listings

### Ads

- Interstitial ads
- EU/UK consent form (Google UMP)

### Later

- iOS release
- Filipino language
- Operator web dashboard
- Occupancy reports and analytics. The candidate reports are listed under Admin reports and Operator reports
- Gate or sensor integrations
- A second map provider (Google Maps) behind the current map

## Activity and analytics

| Status | Feature |
| ------ | ------- |
| 🟢 | User activity logging (`user_activities`, 27 events including a first app install, the spot-check answer, and a custom ad click, guest device ID, 10-min `listing_view` dedupe, `/privacy` notice). A web activity stores `web (and)` on Android, `web (ios)` on iPhone or iPad, and `web` on a computer |
| 🟢 | Admin Activity reports (`/admin/activity`: Overview, Listings + per-listing detail, Recent Log). The date range starts on Today. Recent Log activity types are a scrolling multi-select with Select all and Deselect all. A pin on the far right of each Overview activity type shows that type as a card above By activity type, and the pin color shows whether it is pinned. The type stays in the list. Each card has an unpin button. By activity type keeps its count order. The pinned types are saved on that device only. The log reloads when that menu closes. Types turned off in System Settings are left out of the menu. The list shows how many events it contains, and there is space below the Activity and User dropdowns. A signed-in name or a guest name on an activity card opens that actor's profile, which has an Activities tab (0156, 0157) |
| 🟢 | Listing Details Activities tab: logged activities for that listing, for admins and the listing's owners/managers, with the Activities screen filters (0127). The date range starts on Today. An admin can open a signed-in name or a guest name to that actor's profile |
