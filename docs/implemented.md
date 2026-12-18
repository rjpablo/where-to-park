# Implemented features and screens

**As of 19 Dec 2026.** This is an inventory of what the app contains today. The plan, and what is still open, is in [feature-status.md](feature-status.md). Checks for that behavior are in [test-cases.md](test-cases.md). The design history, including changes that were later revised, lives in [spec.md](spec.md). API shapes are in [api.md](api.md). Push setup is in [push-notifications.md](push-notifications.md). Google sign-in setup is in [google-sign-in.md](google-sign-in.md). Auth mail setup is in [email-delivery.md](email-delivery.md). Cloud builds are in [eas-build.md](eas-build.md).

Where To Park is an Expo SDK 54 app (Android first, web for preview). Routes live in `app/`. The backend is Supabase: Postgres, Auth, Realtime, Storage, and RPCs. Money is Philippine pesos. Listing times and rate days use Asia/Manila. The product language is English.

A feature that depends on a database function only works after that migration has been applied to the database the app is using. The matching SQL is in `supabase/migrations/`.

## Features

- 🟧 **First-launch onboarding:** choice screen, then 3 driver or 3 owner screens, once per device (Android and web)
- **Search:** map, place search, current location, vehicle filter, rate-type filter, distance, hide full, free parking, 🟧 EV chargers, sort, drive-time ETA
- **Listing page:** photos, reviews, navigate, report, open chat, shortcuts
- **Reservations:** request a spot, price before submit, edit while waiting, approve, reject, cancel, driver sessions
- **Pricing:** hourly, daily, flat then hourly, monthly, default rate, days and dates, overnight, free parking, price breakdown
- **Sessions:** walk-in check-in, payments, fees, custom fees, refunds, waive balance, end session
- **Availability:** areas, spot count, Full switch, reserved and unavailable, sessions tab, reservations tab
- **Listing management:** create, edit, delete, verification, areas, rates, fee presets, staff invites, free parking, Collections report
- **Messages:** inbox, chat, photos in chat, notifications, push
- **Account:** email sign-in, Google sign-in, accounts on this device, profile, saved vehicles, shortcuts, privacy policy, contact us
- **Links:** an https link to the public site opens that page in the installed Android app. The host list is `web-host.json`
- **Admin:** verification queue, moderation, contact messages, push switches, search radius limit
- **Ads:** AdMob banners on Android (not on web, not for admins)

## Who uses it

| Person           | How they get there                                      | What they can do                                                                                                                                       |
| ---------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guest            | No sign-in                                              | Search, open a listing, see rates, photos, reviews and availability, navigate, send a Contact Us message                                               |
| Driver           | Any signed-in account                                   | Everything a guest can do, plus saved vehicles, shortcuts, reviews, reports, chat, and reservation requests where the listing allows them              |
| Staff            | Invited by an owner or manager and assigned to listings | Availability, walk-in check-in, sessions, payments, fees, refunds, and chat for those listings. Cannot change rates, areas, staff, or listing settings |
| Owner or manager | Creates a listing, or is invited as a manager           | Everything staff can do, plus listing details, photos, areas, rates, fee presets, overnight, reservation requests, and staff invites                   |
| Admin            | `profiles.is_admin`                                     | Publish, verify, or reject listings, moderate reports, read and delete contact messages, turn push types on or off, set the search radius limit        |

Operator membership roles are `owner`, `manager`, and `staff`. Admin is a profile flag, not a membership.

The sidebar (☰ on Find Parking) changes with the account. Guests see Sign in, List your parking space, and Contact Us. Choosing List your parking space as a guest opens sign-in, which also offers creating an account, and continues to listing setup after sign-in. Signed-in people also see My profile, Messages, Notifications, Sessions, and Saved vehicles. People with a listing or a staff membership see My listings; everyone else sees List your parking space. An owner or a manager also sees Reports. Admins also see Verify listings, Moderation queue, Contact messages, Push notifications, and System settings. Counts and the red attention dot come from `get_sidebar_counts`.

## Screen index

| Screen                 | Route                           | Header                 |
| ---------------------- | ------------------------------- | ---------------------- |
| Find Parking           | `/search` (also `/`)            | Find Parking           |
| 🟧 Onboarding          | `/onboarding`                   | none                   |
| Sign in                | `/auth`                         | Sign in                |
| Google return          | `/oauth-callback`               | Signing in             |
| 🟧 Reset password      | `/reset-password`               | Reset password         |
| Accounts               | `/accounts`                     | Accounts               |
| Profile                | `/profile`                      | Profile                |
| Notifications          | `/notifications`                | Notifications          |
| Shortcuts              | `/shortcuts`                    | Shortcuts              |
| Saved vehicles         | `/vehicles`                     | Vehicles               |
| Privacy Policy         | `/privacy`                      | Privacy Policy         |
| Contact Us             | `/contact`                      | Contact Us             |
| Listing details        | `/location/[id]`                | Listing details        |
| Reserve a spot         | `/reserve/[locationId]`         | Reserve a spot         |
| Sessions               | `/sessions`                     | Sessions               |
| Session (driver)       | `/sessions/[id]`                | Session                |
| Messages (one thread)  | `/chat/[locationId]`            | Messages               |
| My listings            | `/operator/listings`            | My listings            |
| Listing                | `/operator/hub/[id]`            | Listing                |
| List Your Space        | `/operator/onboarding`          | List Your Space        |
| Edit listing           | `/operator/edit/[id]`           | Edit listing           |
| Areas                  | `/operator/areas`               | Areas                  |
| Area                   | `/operator/area-edit`           | Area                   |
| Rates                  | `/operator/rates`               | Rates                  |
| New rate / Edit rate   | `/operator/rate-edit`           | Rate                   |
| Fee Presets            | `/operator/fees`                | Fee Presets            |
| Staff                  | `/operator/staff`               | Staff                  |
| Reports                | `/operator/reports`             | Reports                |
| Collections            | `/operator/reports/collections` | Collections            |
| Messages (inbox)       | `/operator/inbox`               | Messages               |
| Availability           | `/operator/availability`        | Availability           |
| Available slots editor | `/operator/slots-editor`        | Available slots editor |
| Check In               | `/staff/checkin`                | Check In               |
| Session (staff)        | `/staff/session`                | Session                |
| Edit details           | `/staff/session-edit`           | Edit details           |
| Apply payment          | `/staff/session-pay`            | Apply payment          |
| Add fee                | `/staff/session-fee`            | Add fee                |
| Verification Queue     | `/admin/verify`                 | Verification Queue     |
| Moderation             | `/admin/reports`                | Moderation             |
| Contact messages       | `/admin/contact`                | Contact messages       |
| Contact message        | `/admin/contact-item`           | Contact message        |
| Push notifications     | `/admin/push`                   | Push notifications     |
| System Settings        | `/admin/settings`               | System Settings        |

Opening a screen from a link with no back history still shows Back. It goes to that screen's parent (`src/lib/backFallback.ts`) instead of leaving the app.

## Links from the web

The public site is the first host in `web-host.json` (today `where-to-park.expo.app`). Its pages (home, search, a listing, and the other screens) are Android App Links. Tapping one with an app build that includes that host opens that page in the app. Typing the address in Chrome can offer Open in the app. With no app installed, the page stays in the browser. On an Android phone or tablet, when the page stays in the browser, the site shows its own Open in the app prompt (`src/components/OpenInAppPrompt.web.tsx`; the app build renders nothing there). It is not shown on iPhone, iPad, or a desktop browser, and not on `/oauth-callback`. Dismissing it hides it for the rest of that browser tab. Open sends that page to the installed app (`wheretopark://` via a Chrome intent). If the app is not installed, the same choice opens the Play Store listing for `com.thebadcompany.wheretopark`. The site serves `/.well-known/assetlinks.json` for `com.thebadcompany.wheretopark`, listing the EAS keystore certificate and 🟧 Google Play's app-signing certificate, so EAS APKs and Play installs both verify. Google sign-in that returns to `/oauth-callback` on the website stays in the browser. iOS claims the same hosts. The Apple association file is not published: it needs the Apple Team ID, and iOS is not released. `wheretopark://` links still open the app. Replacing the address is in [eas-build.md](eas-build.md). The current website already serves the association file. An already-installed app opens https links only after a build that includes the host list.

## Finding parking

**Find Parking** (`/search`) is the home screen. The first search uses the device's current location once a vehicle is selected. With no saved vehicle, that search waits until one is saved. If the location is not available, no search runs and no other place is searched. When location access is denied and an admin has saved a default map center, the map opens on that place. A shared link with coordinates still opens that place. A map shows listing pins. Each pin is blue with white text, verified or not. It shows the free spots, or P when free spots are not tracked. A full listing keeps the grey pin. A cluster number adds those free spots. A listing that does not track spots counts as zero and the number ends with +, because more spots may be free. When several listings in the cluster do not track spots, they add one less than how many there are, still with +. One tracked listing with 4 spots and three that do not track shows 6+. The results sheet uses that same total, such as "4 listings · 6+ spots available". Tapping a cluster animates it into the pins and smaller clusters inside it. The map ends just under the minimized results sheet, so the centre cursor sits in the map that stays visible. A bottom sheet lists the same results in two heights: Minimized and Normal. Normal covers 58.5% of the search screen. Maximized is turned off for now. Dragging the handle moves the sheet even after the results list has been scrolled. Minimized replaces the drag bar with a double up arrow and the text "more details". Every parking search minimizes the results sheet, including the device location and Search this area. A filter or sort change leaves the sheet where it is. Place search uses Photon. Suggestions while typing float over the vehicle dropdown and Search this area, and stay behind the results sheet. The field stays focused while typing. It blurs when a suggestion is picked, the keyboard closes, or the tap is outside the field. Choosing a suggestion closes the keyboard, minimizes the results sheet, moves the map to that place, and searches for parking there. The ◎ button uses the device location and does not search by itself. When location access is denied, tapping it shows an alert, and Open settings opens the app settings where location can be turned on. Tapping a result opens Listing details.

🟧 **Recent location searches.** The device remembers the last 3 places picked from the location search suggestions. When the search field is focused and empty, they show below it, newest first, with a clock icon; tapping one works like picking that suggestion. 🟧 Clearing the field with the X button shows them too and keeps focus in the field. The history is shared by Find Parking and the pin picker's address search on List your parking space and Edit listing.

🟧 **Bug fix: map missing.** Before the device location arrives, or when it is off, Find Parking shows a map of the Philippines instead of an empty area. When location access is denied or blocked and a default map center is saved in System Settings, the map opens on that place at the usual search zoom. With no center saved, that denied map stays on the Philippines. Nothing is searched until there is a location, a place, or Search this area.

🟧 **Share a search.** The results sheet has a Share button. It shares `https://where-to-park.expo.app/search?lat=…&lng=…&place=…&r=…&v=…&rate=…&free=…&ev=…&full=…&sort=…`: the system share sheet on Android, the browser share sheet or a copied link on the web. Opening it runs the same search with the same distance, filters and sort, on the website or in the installed Android app. Bad values are ignored and bad coordinates open Find Parking as usual. The web page title and description name the place ('Parking near Makati City | Where To Park'), with canonical, Open Graph and Twitter tags set in the browser and site-wide defaults in the served HTML. See [deep-links.md](deep-links.md).

🟧 **Crawling and link previews (web).** `/robots.txt` keeps private screens out and points to `/sitemap.xml`. Each web deploy writes the sitemap: the home page, 44 reviewed popular places across the Philippines, and the cities with published listings (Binalonan today), each as the search page's canonical link. Shared links preview with one branded 1200×630 image that promotes the app: Google Play badge and a QR code to the Play listing. The Google Search Console verification tag (from `web-host.json`, set Nov 22) is in the served HTML. See [seo.md](seo.md).

After a new area search, the map zooms in when it shows more than the search limit, so the farthest corner is that limit. A toast at the top says the search was limited to that distance. It uses the same toast as the rest of the app, on a yellow background, and fades on its own. Otherwise it zooms out around the search centre when a result pin is off the map. If every pin is already on screen and the map is within the limit, the camera stays where it is. Changing filters, sort, or a live availability refresh does not move the map.

Maximized is turned off, so the results sheet stops at Normal. On Android, with no screen to go back to, a sheet at Minimized or Normal uses "Press back again to close the app" on the first press and a second press within 2 seconds closes the app. If there is a screen to go back to, back navigates as usual.

A driver picks a saved vehicle in a centered dropdown below the location search, signed in or as a guest. The control shows that vehicle's type icon and name, with no Vehicle label, and search uses that vehicle's type. **Edit vehicles**, with a pencil icon, sits at the bottom of that menu and opens Saved vehicles. With no saved vehicle, **Enter Vehicle Details** stays open until one is saved, and Find Parking does not search until then. It asks for a name (Vehicle N) and a vehicle type, and each type choice shows its icon. **Add plate number** reveals an optional plate number, and saving selects that vehicle. Before any search, the results sheet is minimized and says to search for a location or move the map and select "Search this area". The focused field stays above the keyboard. A guest's vehicles stay on this device and are the list on Saved vehicles. A signed-in driver's vehicles stay on the account. Filters: rate type, **Free parking**, 🟧 **⚡ EV chargers** (only listings with EV chargers; result cards show a green ⚡ EV badge), and Show Full last, plus a distance slider. Scrolling the results moves those controls, the distance slider, Sort by, and the note about distance and travel time with the list. A read-only summary of the current values fades in once the bottom of that block passes the bottom of the summary, and fades out as the block scrolls back. The summary wraps instead of being cut off. The slider runs from 0.5 km up to the configured search limit. That limit is 50 km until an admin changes it, and every search uses it no matter how much of the map is on screen. When the visible map is smaller than the limit, the slider moves to that area and the list and pins show only results inside it. When the map is wider, the slider stays at the limit, the map zooms in so its farthest corner is that limit, and a toast says the search was limited to that distance. The Within label and the thumb follow the finger. The list and pins update after the slider stays on a value for a moment, and as soon as it is released. Changing a filter or the sort keeps the slider where it is. Full listings are hidden until that filter is turned on. Free parking, when on, shows only listings marked free. Sort: distance, price, rating, eta, open spots. Drive-time ETAs use OpenRouteService, with a straight-line fallback. When a search finds nothing, the list says to update the filters or update the search area, and Sort by and the note about distance and travel time are hidden. The filters and the distance slider stay. Pins and the list show how many spots are free. A result row shows the name, free spots, distance, price, rating, Center, and Navigate, and does not show the listing address. Center puts that listing on the map centre, zoomed so the farthest corner is 0.5 km away, and leaves the results sheet where it is. Navigate opens the chosen maps app. A free listing's price reads Free. A listing is full when every relevant area is full.

## Listing details

**Listing details** (`/location/[id]`) is the public page for one listing. Tabs are Overview, Reviews, and Photos.

The header shows the name, a Verified or Unverified badge, the hours when they are set, how many people are viewing, free spots, and when availability was last updated. It does not list the areas or who listed it. **Navigate** (with an icon), **Reserve a spot**, and **Open Chat** sit in the header. Reserve a spot is an outline button under Navigate, and only when the listing allows requests. Navigate opens the chosen maps app. Open Chat opens that listing's thread. A photo strip opens a full-screen viewer. Photos are the operator's gallery plus photos attached to reviews. Review photos are tagged "From a review". A free listing shows Free parking instead of rates, and the overnight setting is hidden. 🟧 A listing with EV chargers shows an outlined green ⚡ EV chargers badge next to its name.

Overview shows who listed it, then the address, then rates, rules, and contact. When the listing does not allow requests, the page says reservations are not allowed. **Report listing** is at the bottom of the tabs for a signed-in driver, and the form opens in a sheet. The listing's owner, managers, and staff do not see it. Staff assigned only to other listings still can. On the Photos tab, photos stay in a grid. An owner or manager can add listing photos (up to 8; the first is the cover), drag them into a new order, and delete one from the overlay button after confirming. Photos from reviews stay as they are.

Owners and managers also see **Allow overnight** on this page. When it is on, a start time, an end time, and a price are required. The two times must differ and the price must be greater than 0. The window may cross midnight. Everyone else sees a short overnight line only when it is already on.

Reviews can be written by a signed-in driver, with a star rating, text, and photos. A review can be reported, and that form opens in the same sheet. Guests see the Photos tab as a grid of the same collection.

## Reservations and driver sessions

A reservation is a parking session whose start is still in the future. The listing must have **Allow reservation requests** on (set during listing creation and on Edit listing). While that is on, the operator can write a note for drivers, such as how to pay the reservation fee. The driver picks a saved vehicle or types one, a plate, a start, and an end. The price breakdown is shown before the request is sent. After a new request is sent, that note is shown in an alert, and the same text is posted in the chat between the listing and the driver. The stay is assigned to the Main area when that area accepts the vehicle, otherwise the next area that does.

**Sessions** (`/sessions`) lists the signed-in driver's sessions in sections: Waiting for approval, Approved reservations, Active, Previous, Rejected, Cancelled.

**Session** (`/sessions/[id]`) shows the place, status, plate, vehicle, start, end, and a collapsible planned price. While the request is waiting, the driver can edit it (back on Reserve a spot) or cancel it. An approved reservation can be cancelled. Cancel is a button; the slide-to-confirm control appears in a dialog after that, with **Keep it**. **Open Chat** is at the bottom and opens the listing chat.

Staff approve or reject a waiting request from the staff session screen. A pending reservation does not get Cancel, Apply payment, or Add fee until it is approved. A walk-in started by staff has no approval step and is treated as already approved. Staff can change the area of a reservation. They cannot edit its vehicle, plate, times, or rate. On the Availability Reservations tab, an approved reservation is tagged **Approved**. A waiting one is tagged **For Approval**.

Reject works like cancel: a **Reject** button, then a dialog with **Slide to reject** and **Keep it**.

## Pricing

One database function, `price_stay`, prices a stay. Session quotes, reservation quotes, walk-in quotes, and the Rates preview all call it. The Rates preview stays hourly: it does not switch a stay onto a monthly rate.

Rate types an owner or manager can save:

- **Hourly.** A price per hour.
- **Daily.** A price per day.
- **Flat then hourly.** A flat amount for the first N hours, then a succeeding hourly amount. The breakdown shows "Flat for first Nh" and "N succeeding hours".
- **Monthly.** Used when that rate is chosen. It does not price an ordinary hourly stay.

A rate can be limited to days of the week (Asia/Manila, based on the day the stay starts), an effective date range, and one area. The default rate applies every day, has no dates, is not limited to an area, and cannot be deleted. Deactivating a rate that is in use moves those hours onto the rates that are in effect.

**Overnight** is not a rate row. It is a listing setting. Hours that fall inside the overnight window are left out of the hourly total. One overnight fee is added for each night the stay covers, including a window that crosses midnight. A monthly stay is unchanged. The breakdown line reads "Overnight: 1 night". If every hour is inside the window, the quote is the overnight fee only.

**Free parking** is a listing setting, not a rate. For a new listing the switch is on List Your Space. For an existing listing it is on Edit listing, and it is saved with the rest of that form. Turning it off also stops counting spots. While it is on, a stay is ₱0 and the breakdown says Free. Overnight and saved rates are not used for the price. The rate list stays available.

## Walk-in sessions and money

**Check In** (`/staff/checkin`) starts a walk-in: area, vehicle, plate, start (now by default), optional end, and a rate (Automatic or a chosen rate). The planned price is shown before save. One plate can have only one open session at a listing. If the area is full, or switched to Full, staff can still create the session after a confirmation. Saving returns to Availability.

**Session** (`/staff/session`) is the staff view of one session or reservation. It shows the plate, vehicle, listing, area, status, and a collapsible price calculation. 🟧 Success messages use the shared in-app toast: it appears at the top, just below the header, with a red-orange, yellow, or green background (error, info, and success) for about 3 seconds. Error text is white. Info and success text is dark. It does not push the layout. On this page that includes 'Session saved', 'Payment of ₱X recorded', 'Refund of ₱X recorded', 'Added <fee> ₱X', 'Removed <fee> ₱X', 'Area updated', 'Reservation approved', and 'Reservation rejected'. The same toast is used app-wide for other success confirmations (Availability, Areas, fees, rates, staff, profile, accounts, moderation, settings, listing details, and similar). Errors stay on the page. Open walk-ins can have their details edited from a 🟧 pencil icon in the blue header (same as the old Edit details button: only while the walk-in is open; a reservation is not edited here), a fee added, a payment applied, and the session ended. Ending with a balance still due can record that payment or, when allowed, waive the balance with a reason. A finished session that was overpaid, or a cancelled reservation that already had a payment, can record a refund. 🟧 **Open Chat** is at the bottom only for sessions booked by a driver (a reservation, including after it has started). It opens that driver's thread. Walk-ins have no button: the driver has no account in the chat.

**Edit details** (`/staff/session-edit`) changes vehicle, plate, times, rate, and note for an open walk-in. A reservation cannot be edited here.

**Apply payment** (`/staff/session-pay`) records cash or another method against the balance, with an optional note. It is hidden for a reservation that is still waiting for approval.

**Add fee** (`/staff/session-fee`) lists saved fee presets. 🟧 Tapping one applies it immediately and returns to the Session page (🟧 with an 'Added <fee> ₱X' toast). **+** on the right of the **Saved fee** label opens **Add custom fee** in a bottom sheet (name and amount). A custom fee is stored as an additional charge with no preset; it is not saved as a preset. If there are no saved fees, the screen says to tap + to add a fee. Waiting reservations cannot take a fee. An additional fee can be removed from the session screen while the session is open.

## Availability

Availability is counted per area, then added up for the listing.

Every listing has a **Main** area. It cannot be renamed or deleted. An area can monitor a spot count or not, and can accept all vehicle types or only some. Free spots in a monitored area are total spots minus started open sessions in that area, minus Reserved, minus Unavailable, and never below zero. Switching the area to **Full** makes drivers see zero spots. Unmonitored areas do not contribute a number. A listing is full only when every area that takes the vehicle is full. Future reservations do not take a spot until they start.

**Availability** (`/operator/availability`) picks an area. For a monitored area it shows 🟧 **Free Spots** with the free count (number only), 🟧 **−** and **+** buttons on either side that change it by one and save straight away (− disabled at 0, + may go above the area's total; sessions still update it), a pencil to the slots editor (🟧 hidden for now, rj Dec 13 2026), and the Full switch 🟧 (its thumb keeps the default colour when on). For an unmonitored area it shows Available or Full. Below that, **Sessions** and **Reservations** are separate tabs. Each tab has its own plate filter. **+** opens Check In for the selected area.

**Available slots editor** (`/operator/slots-editor`) sets how many spots in that area are Reserved or Unavailable. Those counts reduce the free number. They are not named parking bays.

## Listing management

**My listings** (`/operator/listings`) lists the listings this account can work on, with free spots or Full, and verification state. **+ Add a listing** starts onboarding once the email is verified. A rejected listing can be resubmitted.

**List Your Space** (`/operator/onboarding`) collects the name, map pin, a listing type (Commercial, Residential, or Public), a Rules field, up to 8 photos, areas, rates, and whether reservation requests are allowed. Step 1 has no Allowed vehicles field. After the pin, the Areas step starts with Main. Main cannot be renamed or deleted. More areas can be added with a plus icon on Add area, and an extra area is removed with a trash icon. At least one area is required. Each area has a name, allowed vehicle types, and Track capacity. The note says areas can separate vehicles (for example cars and motorcycles) or hold their own rates, such as valet. At least one vehicle type is required, and choosing every type allows all vehicles. Total capacity shows only while tracking is on. The next step is Rates only: Track capacity and Total capacity are not on it. One note says to configure rates for the areas from the previous step, and on the same line that discounts and other fees can be added later on the listing's menu. Free parking has space under it before the rates. Add rate shows a plus icon. The first time Rates opens, the Edit rate sheet opens with Regular Rate linked to the areas then. That rate is added only when it is saved. Closing the sheet leaves it off the list, and coming back does not open the sheet again. A saved rate does not gain areas added later. A paid listing is created with only the rates saved on this step. Free parking still creates a Free rate in the background. Amounts start empty. Every day starts selected, and at least one day is required. Each rate is read-only, with a pencil to edit and a delete icon that asks first. Its lines are labeled, including Days and Area or Areas, and they sit close together. Days show Weekdays, Weekends, or Any day when the selection is exactly that. Edit opens a sheet for that rate: name, type, amounts, days of the week, and the areas it applies to. The keyboard Next key moves from the name through the amount fields. The last amount field uses Done. The sheet stays above the keyboard, and the focused field scrolls into view. The vehicles it applies to are the vehicles of those areas. Next is refused until every area has a rate on every day. The message is one line per area. An area with no rate says so, without listing every day. An area missing some days names those days. Free parking is on this step. Business hours use the system time picker and show as a 12-hour clock. Open all day is off by default. When it is off, an opening time and a closing time are required. Listing details show the hours. The default rate is Flat then hourly, listed first. Each step opens at the top of the form. The review does not show the pin or its coordinates. The submit button is Submit for review. An admin sees Mark as verified, then Publish now, on the last step. Neither switch has a note under it. Both start off. Publish now makes the listing findable and leaves it unverified, and the button reads Publish now. Mark as verified marks it verified and leaves it hidden. Both together verify and publish it. With both off, it stays hidden until an admin publishes it. While the listing is being reviewed, the operator can change the details or add areas, rates, and fees. The first photo is the cover, with no Cover label. Add photos shows a plus icon. Each photo is removed with a trash icon over the photo. Submitting a step with a missing or invalid field outlines that field and moves to it. The header back button and the system back button ask before the form closes. The step Back button does not. Choosing it, or **+ Add a listing**, requires a verified email first. A Google sign-in counts. An email and password account opens **Verify email** (`/verify-email`) and is sent a link; opening that link on the same device continues to listing setup. An account with no email is asked to sign in with email or Google. Sign-in itself does not require the link. The sender is one database row, currently Gmail over SMTP. That row is on, and the Send Email hook is connected on staging, so the message comes from that address. The Auth email rate limit still caps how many go out. While requests are on, a note for drivers can be entered. The listing is then submitted for verification. The address is optional and sits on the pin step. A blank address is taken from the pinned place. 🟧 **EV Charging** is a switch on step 1, off by default, and the review shows it. **Free parking** is on the Rates step. When it is on, the rate fields are hidden and a rate is not required. The Rules step does not mention cash-only payment. **Track capacity** is on the Areas step and starts off for each area. While it is off, the capacity field is hidden, spots are not counted, and the review does not show the number. The note under Track capacity reads "Control the number of spots are free" in both switch states. The capacity number is kept either way, and it has to be a whole number of at least 1. A new listing stays hidden until an admin publishes it. 🟧 After the submit, the app opens the new listing's menu (the listing page with Edit, Areas, Rates and the rest), not Location details, and Back does not return to the form. Place search and ◎ sit on the pin map. Dragging the map pans the map rather than the form.

**Listing** (`/operator/hub/[id]`) is the operator home for one listing. Each button has an icon. Owners and managers see Availability, then View listing, then Areas, Rates, Fee presets, and Staff, then Messages, then Edit details. A free listing hides Fee presets. Rates stays available. Staff see Availability, View listing, and Messages. Owners and managers can delete the listing by sliding to confirm. Delete is refused while sessions are still open, and the dialog offers a way back to Availability.

**Edit listing** (`/operator/edit/[id]`) changes the name, pin, optional address, rules, the default area's allowed vehicles, business hours, the free-parking switch, 🟧 the EV Charging switch, and the reservation-requests switch. Photos are changed on Listing details. While requests are on, the note for drivers can be edited. Those two settings are saved with the form and load again when the listing is still hidden. A blank name or an invalid reservation note is outlined and the cursor moves to that field. The header back button and the system back button ask before the form closes. A successful save closes the form and returns to the listing menu. The address field is on the pin picker. A blank address is taken from the pinned place. Spot capacity is not edited here. **Manage areas** opens Areas. Turning free parking off stops counting spots and keeps the capacity number. 🟧 Track capacity is set per area on Areas (no longer on Rates or Edit rate).

**Areas** (`/operator/areas`) lists areas. The listing name is not shown. **+ New area** opens the name form in a sheet. Saving opens that area. Delete asks first. Main has no delete.

**Area** (`/operator/area-edit`) sets the name (read-only for Main), whether spots are monitored, the total when they are, and the vehicle types. No types selected means every type. It lists the rates assigned to the area. **Edit** opens **Area rates** (`/operator/area-rates`), where an existing rate can be selected or a new one added with the same form as List Your Space. A rate that is not selected stays as it is and is not archived. Saving the area uses that form's check: every day needs a rate, and an area with none says so. Free parking does not require a rate. Closing the area asks first only after a change.

**Rates** (`/operator/rates`) does not show the listing name. A single area has no extra Rates heading and no vehicle line under it. With 2 or more areas, each area is a heading with its vehicles. 🟧 It has no Track capacity switch (it is on Areas). The default rate is on top when one remains, then each area's rates (PAD-6). **Add rate** (or **Add rate to <area>**) is under that list and shows a plus icon. **Price preview** is at the bottom and opens a bottom sheet, with Close on the right of the title. Hide archived is not shown. A new paid listing has no default rate. Free parking still has a Free rate in the background. An older listing keeps its default, and that default is left off this screen and off Listing details once every area has a rate of its own. It still prices a stay only when no area rate applies. The preview opens in a bottom sheet with an area choice, the area's vehicle types, date, time and hours, and quotes with that area's rates. Rates of a deleted area never show. 🟧 Deleting an area is a soft delete (0097): the area disappears everywhere, its rates go with it, past sessions keep it, and its name can be reused. Set as default is gone (only the default is listing-wide). 🟧 New/Edit rate has no Vehicle field: a rate takes its area's vehicle types (the default: all vehicles), and each row shows them. 🟧 Track capacity is no longer on New/Edit rate (it is the Main area's setting, not a rate's). Free parking is not on this screen. Each row is edited with a pencil icon, and can be activated, deactivated, or archived. Errors on this screen are alerts. A rate assigned to an area cannot be deactivated or archived here, and that alert names the area. A problem with Price preview stays in the sheet. Leaving it unselected on Area rates does not archive it. The preview uses the same price function as a real stay, including a flat-rate split and an overnight line when the sample hours fall in the window.

**New rate / Edit rate** (`/operator/rate-edit`) does not show the listing name or an Applies to sessions line. It is the rate form: type, amounts, days of the week, and effective dates. Errors are alerts. Saving returns to the list.

**Fee Presets** (`/operator/fees`) does not show the listing name. Presets are named extra charges (for example a lost ticket) that staff can apply to a session. **+ New preset** opens the name and amount in a sheet. Edit on a row opens that same sheet.

**Staff** (`/operator/staff`) does not show the listing name. It lists members. **+ Invite staff** opens the email or phone form in a sheet. The screen never says whether that account already exists. An existing account is not added immediately. They get a notification with Accept and Decline, and appear in Members only after Accept. Resend waits three minutes. An invite can assign the person to specific listings.

**Reports** (`/operator/reports`) is for an owner or a manager. Staff do not see it. When the account runs more than one operator, the screen asks which one. The only report is Collections.

**Collections** (`/operator/reports/collections`) shows what that operator collected. A listing dropdown starts on All listings. Under it, a date-range dropdown starts on Today, in Philippine time, and can be Yesterday, Last 7 days, This month, or Custom. Custom opens the system date picker for the start and the end. Payments is one total for the range, not split by method. Collected is payments minus refunds. Extra fees are not shown. Waivers and refunds in the range are listed separately. Still to collect is the unpaid balance of sessions that are still open, as of now, and it does not follow the dates. Each payment and refund in the range is listed underneath, newest first, up to 200 lines, and a payment line names its method.

## Chat and notifications

**Messages** (`/operator/inbox`) is the thread list: conversations as a driver, and, for staff, driver threads on their listings. A row shows the latest message and an unread mark. Opening a row goes to **Messages** (`/chat/[locationId]`). A `driverId` query opens that driver's thread. The thread is text plus a photo. Photos use a signed URL.

**Notifications** (`/notifications`) lists the latest notifications. Tapping one marks it read and opens the related screen: a reservation request opens the staff session, a decision opens the driver's session, a chat opens the thread, a listing review opens the listing, a staff invite stays here so it can be accepted or declined, and admin items open the matching admin screen. Unknown types stay on the list.

Push is Android, through Expo and FCM. The app registers this device's token after sign-in. Sending is done by the `send-push` edge function. Admins can turn each push type off without stopping the in-app notification. A new chat message is pushed without an in-app notification row. Tapping a push uses the same destinations as the list.

## Account

**Sign in** (`/auth`) is email and password, create account or sign in, and Google. **Continue with Google** uses the Google logo on a white button with a gray border. Phone OTP is in the screen and turned off unless `PHONE_SIGN_IN_ENABLED` is on. After Google, a new account finishes a display name. A `next` parameter returns the person to the page they were trying to open. A failed Google sign-in shows the error on the signing-in screen, with **Back to sign in**. A successful one leaves that screen: a new account finishes a display name, and an existing account opens the page they were trying to reach, or Find Parking.

🟧 **Forgot password?** (under Sign in) emails a reset link and always answers 'If an account uses <email>, we've sent it a link …', so it never shows whether an account exists. Another request on this device waits 3 minutes, and a second recovery mail to the same address waits 3 minutes as well. A failed send does not start that wait. The link opens **Reset password** (`/reset-password`; `wheretopark://reset-password` in the app, the website's `/reset-password` on the web) on the device that asked for it, where the person picks a new password (8+ characters, typed twice) and is signed in. An expired link offers Request a new link. A Google-only account gets a password added this way. The sender is one database row, currently Gmail over SMTP. That row is on, and the Send Email hook is connected on staging, so the message comes from that address. The Auth email rate limit still caps how many go out.

🟧 **First-launch onboarding** (`/onboarding`, no header) is shown by the start route (`/`) on the first normal open on a device, Android and web. It asks 'What brings you here?' (**I'm looking for parking** / **I have a parking space**), then shows 3 screens for that path with progress dots, **Next**, swipe, **Skip** (top right, every screen) and a back arrow (Android Back too) that steps back, and from the first screen of a path returns to the choice. The driver path ends with the location priming: **Allow location and start** (system dialog, then Find Parking), **Not now** and a **Sign in** link; if location was already answered the button is **Get started**. The owner path ends with **List my space** (a guest goes to Sign in, then listing setup, as the sidebar's List your parking space does) and **Explore first**, plus a note that a verified email is needed; it asks nothing about location. Finishing or Skip stores `wtp-onboarding-seen`; finishing a path stores `wtp-onboarding-path`. A signed-in user, or a device with saved accounts or shortcuts, never sees it, and an open from a shared search link goes straight to Find Parking (onboarding shows next time). The web Open in the app bar is hidden on it and there are no ads.

**Accounts** (`/accounts`) keeps accounts saved on this device. Switch, add, sign out one account, or continue as a guest. Add account opens Sign in with "Add an account: sign in with its email or Google" and no second line under the logo.

**Profile** (`/profile`) sets the display name and photo, shows the phone when there is one, and can link Google. The photo is used in chat and reviews.

**Saved vehicles** (`/vehicles`) lists saved vehicles. A guest sees the vehicles kept on this device. A signed-in driver sees the vehicles on the account. Both can add one, edit one with the pencil, or delete one. The current vehicle is first, with (current vehicle) on its own line under the type and plate. Each row starts with that vehicle's type icon. **New vehicle** is at the bottom of the list and opens the form in a sheet: name (starting at Vehicle N), vehicle type with its icon, and an optional plate number. The focused field stays above the keyboard. Edit opens the same form filled in. The others have **Mark as current**. Delete is a trash icon and asks first, then a toast says Vehicle deleted. Deleting the current vehicle says it cannot be deleted until another vehicle is marked current. The only vehicle cannot be deleted. A signed-in driver's vehicle leaves the list, search, and new reservations, and the row stays so an earlier reservation keeps its link. Reserve a spot can pick a saved vehicle.

**Shortcuts** (`/shortcuts`) are the signed-in user's saved listings. On Listing details, **Add shortcut** saves the listing. The shortcuts screen reorders them by holding a row and dragging, and delete asks first. Signing in can merge shortcuts that were saved on the device before the account existed.

**Privacy Policy** (`/privacy`) is public. Its Advertising section discloses the Google AdMob banner ads in the Android app and the advertising ID (last updated November 15, 2026).

**Contact Us** (`/contact`) is public. Category is Issue, Feedback, Suggestion, or Inquiry, with a message and up to five images. A reply email or phone is optional. Guests are remembered on the device so the same person is not treated as a new sender every time.

## Admin

**Verification Queue** (`/admin/verify`) lists listings waiting for verification. An admin can open the page, publish it without verifying it, verify it, or reject it with a reason. Publishing makes it visible in search and leaves it Unverified. Verifying also publishes it. Rejecting hides it. The operator is notified.

**Moderation** (`/admin/reports`) acts on reports of listings and reviews: resolve, hide, or dismiss.

**Contact messages** (`/admin/contact` and `/admin/contact-item`) lists Contact Us submissions. An admin can open one and delete it. Images must be cleared before the message itself is deleted.

**Push notifications** (`/admin/push`) is one switch per notification type. Turning a switch off skips the phone push. The in-app notification is still created.

**System Settings** (`/admin/settings`) is for admins. It sets the search radius limit, a whole number of kilometres from 1 to 500. The default is 50. Everyone's searches use the saved limit. It also sets the default map center: the place name of the saved coordinates is shown, and Edit (`/admin/map-center`) opens a map where the pin can be moved and saved. Clear removes it, and Find Parking returns to the Philippines view when location access is denied. A person who is not an admin does not see this screen in the sidebar.

## Ads

Android builds show one AdMob banner pinned to the bottom of these screens, above the navigation bar: **Find Parking** (below the map and results sheet), **Location Details** (below the scrolling page, which ends in Open Chat with a gap above the ad), **Notifications**, **Sessions** (driver), and **Availability** (Sessions and Reservations tabs; the + button stays in the list header above the ad). The banner is only as tall as the ad. The navigation-bar inset sits outside that box, so the ad is not left above an empty band. No other screen shows ads: sign-in, chat threads, forms, payment and fee screens, profile and settings stay ad-free.

Guests, drivers, operators, managers, and staff see ads. Admins (`profiles.is_admin`) never do. The web app never shows ads. The banner takes no space until an ad loads, and a failed load leaves no gap. Development builds always use Google's test banner; release builds use the real Where To Park unit. Setup and IDs: [admob.md](admob.md).

- 🟧 **User activity logging & Admin Activity reports (`0117`, `0118`):** `user_activities` table + `log_user_activity` RPC (24 event types, 10-minute `listing_view` deduplication, rate limiting, guest device ID via `wtp-device-id`, disclosed in `/privacy`) and admin-only `/admin/activity` (Overview, Listings + `/admin/activity/[locationId]` detail, Recent Log).
