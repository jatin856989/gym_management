# Gym Management Software — Complete Role-by-Role Flow & Feature Guide

**Live Production App:** `https://gym.200-141-1-187.sslip.io`  
**WhatsApp OTP Gateway Console:** `https://wa-otp.200-141-1-187.sslip.io`

---

## 1. System Overview & All 7 User Roles

This is a **multi-tenant Progressive Web App (PWA)** — one deployment serves unlimited gyms, with strict PostgreSQL Row-Level Security (RLS) isolating every gym's data.

| Role | Scope | How They Log In | Lands On |
| :--- | :--- | :--- | :--- |
| **Platform Admin** (`admin`) | Entire SaaS platform | Gym code: `admin` + username + password | `/admin` |
| **Gym Owner** (`owner`) | Full control of their gym | Gym code + mobile + password **or** WhatsApp OTP | `/today` |
| **Manager** (`manager`) | Operations, billing, reports, classes, programs | Gym code + mobile + password **or** WhatsApp OTP | `/today` |
| **Front Desk** (`front_desk`) | Members, billing/payments, QR desk check-in, leads, trials, import | Gym code + mobile + password **or** WhatsApp OTP | `/members` |
| **Sales** (`sales`) | Enquiries/leads, free trial bookings, view members | Gym code + mobile + password **or** WhatsApp OTP | `/leads` |
| **Trainer** (`trainer`) | Workout & diet programs, group classes, view members | Gym code + mobile + password **or** WhatsApp OTP | `/programs` |
| **Member** (`member`) | Personal fitness, QR check-in, workouts, diet, classes, bills | Gym code + mobile + password **or** WhatsApp OTP | `/m` |

### Role Permission Matrix

| Capability | Admin | Owner | Manager | Front Desk | Sales | Trainer | Member |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Create/manage gyms & feature flags | ✅ | — | — | — | — | — | — |
| Gym settings, plans, WhatsApp/Razorpay, reviews | — | ✅ | — | — | — | — | — |
| Add/manage staff accounts | — | ✅ | — | — | — | — | — |
| Today dashboard, Reports & CSV exports | — | ✅ | ✅ | — | — | — | — |
| Void payments | — | ✅ | ✅ | — | — | — | — |
| Sell plans, create GST invoices, record payments | — | ✅ | ✅ | ✅ | — | — | — |
| Add/edit/import members & generate member logins | — | ✅ | ✅ | ✅ | — | — | — |
| Reception rotating QR & desk check-in | — | ✅ | ✅ | ✅ | — | — | — |
| Leads pipeline & Free trial bookings | — | ✅ | ✅ | ✅ | ✅ | — | — |
| View member list & profiles | — | ✅ | ✅ | ✅ | ✅ | ✅ | — |
| Group classes setup & schedule | — | ✅ | ✅ | — | — | ✅ | — |
| Workout & diet program templates & assignment | — | ✅ | ✅ | — | — | ✅ | — |
| Member mobile app (`/m/*`) | — | — | — | — | — | — | ✅ |

---

## 2. Authentication & App Installation Flows (Common to All Users)

### A. Installing as a Mobile/Desktop App (PWA — No App Store Needed)
- **Android (Chrome):** Open `https://gym.200-141-1-187.sslip.io` → tap menu (`⋮`) → **Install app** / **Add to Home screen**.
- **iPhone (Safari):** Open `https://gym.200-141-1-187.sslip.io` → tap **Share** → **Add to Home Screen** *(required on iOS 16.4+ for Push Notifications)*.
- **Desktop / Reception Tablet (Chrome/Edge):** Click the **Install** icon in the address bar.

### B. Login Methods (`/login` and `/login/otp`)
```mermaid
flowchart TD
    A["Open /login"] --> B{"Choose Login Method"}
    B -->|"Password Login"| C["Enter Gym code + Mobile/Username + Password"]
    B -->|"WhatsApp OTP (/login/otp)"| D["Enter Gym code + 10-digit Mobile"]
    D --> E["Receive 6-digit OTP on WhatsApp via OpenWA-OTP"]
    E --> F["Enter 6-digit OTP"]
    C --> G{"2FA (TOTP) Enabled?"}
    F --> G
    G -->|"Yes"| H["/login/code: Enter 6-digit Authenticator Code"]
    G -->|"No"| I{"Temporary Password?"}
    H --> I
    I -->|"Yes"| J["/account: Forced Password Change"]
    I -->|"No"| K["Redirect to Role Home (/admin, /today, /m, etc.)"]
    J --> K
```

### C. Security Settings (`/account` — Available to Every Role)
- **Change Password:** Update current password (minimum 8 characters, Argon2 hashed).
- **Two-Step Login (TOTP 2FA):** Turn on/off Google Authenticator / Authy with QR code + manual secret key.
- **Session Security:** 30-day `__Host-gym` `HttpOnly` + `Secure` + `SameSite=Lax` cookie, Redis brute-force rate limiting (per IP & per user), instant server-side session revocation on logout.

---

## 3. Platform Admin Flow (SaaS Owner)

### Login Flow
1. Open `https://gym.200-141-1-187.sslip.io/login`.
2. Enter **Gym code:** `admin`, **Username:** `admin`, **Password:** *(your admin password)*.
3. Lands directly on **`/admin`**.

### Every Feature in Platform Admin (`/admin`)
- **Platform Gym Directory:** View all active gyms with Gym Code (`slug`), launch date, active member count, and 7-day check-in count.
- **Onboard a New Gym ("Add a gym"):**
  - Enter **Gym name**, **Gym code** (e.g., `iron-house`), **GST state code** (e.g., `27` for Maharashtra), **Owner's name**, and **Owner's 10-digit mobile**.
  - Automatically creates the gym, generates a unique QR check-in secret, creates the Owner account, and shows a **one-time temporary password** to share with the Gym Owner.
- **Per-Gym Feature Flags (Instant On/Off Toggles):**
  - `Food plans` — turns Indian nutrition/diet tracker on or off for that gym's members.
  - `Classes` — turns group class booking on or off.
  - `Leaderboard` — turns the monthly gym attendance leaderboard on or off.
- **Reset Owner Password:** One-click password reset for any gym owner if they get locked out (generates a fresh temporary password and forces change on next login).
- **Security (`/account`) & Logout.**

---

## 4. Gym Owner Flow (Complete Gym Operations)

### Login & First-Time Setup Flow
1. Open `https://gym.200-141-1-187.sslip.io/login`.
2. Enter **Gym code** (given by Platform Admin), **Mobile number**, and **Temporary password**.
3. Redirected to **`/account`** to set a permanent password.
4. Lands on **`/today`**.
5. **Recommended Day-1 Setup (under `/manage`):**
   - `/manage` → Set Gym address, phone, timings, UPI ID, Google review link, GSTIN (optional), invoice prefix.
   - `/manage/plans` → Create membership plans (e.g., Monthly, Quarterly, Annual with price & GST %).
   - `/manage/staff` → Add Managers, Front Desk, Sales, and Trainers.
   - `/trials` → Set weekly free-trial slots.
   - `/manage/classes` → Set weekly group classes (Yoga, Zumba, CrossFit, etc.).
   - `/manage/import` → Bulk-import existing members from Excel (`.xlsx`).
   - `/manage/connect` → Turn on push notifications & optionally connect Meta WhatsApp Cloud API + Razorpay.

### Every Module & Feature for Gym Owner

#### 1. Today Dashboard (`/today`)
- **Revenue Card:** Money collected today + 14-day daily collection bar chart.
- **Live KPIs:** Today's check-ins, Total active members, Total dues to collect.
- **Call Today:** Top priority enquiries due for follow-up today (sorted by lead score) with one-tap **Call** button.
- **Renewals This Week:** Members whose plan ends in the next 7 days, with one-tap **WhatsApp** (pre-filled renewal message) and **Call** buttons.
- **Stopped Coming (At-Risk Members):** Active members who haven't visited in 10+ days, with one-tap **WhatsApp win-back** and **Call** buttons.

#### 2. Leads / Enquiries CRM (`/leads`)
- **4-Stage Kanban Pipeline:** `New` → `Contacted` → `Trial booked` → `Trial done` (plus `Won` / `Lost` archiving).
- **Automatic Lead Scoring & Follow-up Dates:** Highlights leads due for calling today, highest scores first.
- **Add Enquiry:** Walk-in, Referral, WhatsApp, Web, or QR source (auto-merges repeat enquiries from the same phone number).
- **Lead Actions:** Log calls/notes, move stages, book a free trial, or **Convert to Member** in one click.
- **Public Enquiry Link Shortcut:** Direct button to open/share `https://gym.200-141-1-187.sslip.io/g/<gym-code>`.

#### 3. Free Trials (`/trials`)
- **Weekly Trial Slot Manager:** Add/enable/disable recurring weekly slots (day, time, max capacity).
- **Trial Bookings List:** See upcoming and past trial bookings; mark attendance as **Came** or **Didn't come** (updates lead stage automatically).
- **Book a Trial for a Lead:** Assign any open lead to an available slot (strict capacity enforcement prevents overbooking).

#### 4. Members, Billing & Invoices (`/members`, `/members/new`, `/members/[id]`, `/invoice/[id]`)
- **Member Directory (`/members`):** Search by name or mobile number with pagination.
- **Add Member (`/members/new`):** Name, 10-digit mobile, optional Referral Code (tracks who referred them), WhatsApp opt-in consent checkbox (triggers Welcome message).
- **Member Profile (`/members/[id]`):**
  - Membership status, expiry date, and total visit count.
  - **Desk Check-in:** One-click manual check-in at reception.
  - **App Login Generator:** One-click **"Create login"** gives the member a fresh password for the Member App (invalidates any previous password).
  - **Sell or Renew a Plan:** Pick plan + optional ₹ discount → auto-generates sequential GST invoice and extends membership cleanly from the day after current expiry (no lost days).
  - **Record Payments:** Partial or full payments via **UPI, Cash, Card, Bank transfer** (idempotent — safe against double-taps), auto-sends payment receipt.
  - **Create Razorpay Payment Link:** Generates an instant Razorpay link for any unpaid invoice; when the member pays online, webhook auto-marks invoice paid & sends receipt.
- **Printable GST Invoice (`/invoice/[id]`):** Full tax breakdown (CGST + SGST or IGST based on GSTIN/state code, or 0% GST if unregistered) with Print / Save PDF button.

#### 5. Workout & Diet Programs (`/programs`, `/programs/[id]`)
- **Workout Plan Builder:** Create reusable multi-day splits from 7 starter templates, customize exercises/sets/reps (`/programs/[id]`), and assign to any member.
- **Diet Plan Builder:** Create reusable Indian diet plans by food type (`Vegetarian`, `Veg with eggs`, `Non-veg`, `Jain`), daily calories, and protein target, and assign to any member.

#### 6. Reception QR Kiosk (`/reception`)
- Displays a full-screen **rotating QR code** that refreshes automatically every **30 seconds** (cryptographically signed so screenshots cannot be shared to fake attendance).
- Open this page on a reception tablet/screen for members to scan on entry.

#### 7. Reports & CSV Exports (`/reports`, `/api/export`)
- **Monthly Selector:** Inspect any month's performance.
- **Revenue Breakdown:** Total collected + bar chart split by payment method (UPI, Cash, Card, Bank transfer, Razorpay).
- **Retention & Conversion KPIs:** Plan **Renewal Rate (%)** and **Trial Show-Up Rate (%)**.
- **Lead Source Attribution:** Enquiries vs. Joined count per source (Walk-in, Referral, WhatsApp, Web, QR).
- **One-Click CSV Downloads:** Payments (for selected month), All Members, All Enquiries.

#### 8. Manage Section (`/manage/*`)
- **Settings (`/manage`):** Gym name, phone, address, timings, UPI ID, Google review link, GSTIN, GST state code, invoice prefix.
- **Memberships (`/manage/plans`):** Create, edit, and activate/deactivate membership plans (name, duration in days, price, GST rate).
- **Classes (`/manage/classes`):** Create/manage recurring weekly group classes (name, weekday, start time, duration, capacity, assigned trainer).
- **Staff (`/manage/staff`):** Add staff members with specific roles (`Manager`, `Front Desk`, `Sales`, `Trainer`), activate/deactivate accounts, reset passwords.
- **Connections (`/manage/connect`):**
  - Switch WhatsApp between **One-tap Manual** and **Automatic (Meta Cloud API)**.
  - Store encrypted WhatsApp credentials (Phone Number ID, Access Token, Meta App Secret) & Razorpay credentials (Key ID, Key Secret, Webhook Secret).
  - View exact Webhook URLs for Razorpay & Meta.
  - View 7-day message delivery summary & recent failures.
  - View all 8 Meta WhatsApp message templates ready to submit for approval.
  - Enable/disable staff **Push Notifications** (e.g., for the 9 PM daily gym summary).
- **Reviews (`/manage/reviews`):** View member-submitted ratings & reviews; approve/publish consented testimonials.
- **Bulk Import (`/manage/import`):** Upload an Excel (`.xlsx`) sheet to import existing members in bulk.

---

## 5. Staff Sub-Role Flows (Day-to-Day Team)

Each staff role logs in at `/login` (or `/login/otp`) with the same **Gym code** and their **mobile number**, and only sees the tabs relevant to their job:

- **Manager:** Sees `Today`, `Leads`, `Trials`, `Members`, `Plans (Programs)`, `QR`, `Reports`, and `Manage → Classes / Import`. Cannot change gym settings, staff accounts, or API keys.
- **Front Desk:** Sees `Leads`, `Trials`, `Members` (add/edit, create member logins, sell plans, record payments, desk check-in), `QR` (reception screen), and `Manage → Import`. Cannot view revenue reports or change settings.
- **Sales:** Sees `Leads`, `Trials`, and `Members` (read-only). Focused purely on converting enquiries into trials and memberships.
- **Trainer:** Sees `Members` (read-only), `Plans (Programs)` (create/assign workout & diet plans), and `Manage → Classes`. Focused on training & classes.

---

## 6. Member Flow (Mobile-First Member App `/m/*`)

### Login Flow
1. Gym staff creates the member at `/members/new` and clicks **"Create login"** on `/members/[id]` (or bulk-imports them).
2. Member opens `https://gym.200-141-1-187.sslip.io` on their phone (and optionally installs it to Home Screen).
3. Member logs in using:
   - **Password:** Gym code + Mobile number + Password (changes temp password on first login), **OR**
   - **WhatsApp OTP (`/login/otp`):** Gym code + Mobile number → 6-digit WhatsApp code.
4. Lands on **`/m`** with a 5-tab mobile bottom navigation: **Home · Train · Eat · Classes · Me** *(plus floating **Check in** QR button)*.

### Every Feature in the Member App

#### 1. Home (`/m`)
- **Weekly Barbell Progress & Streak:** Visual barbell plate progress toward weekly workout goal + consecutive week streak counter.
- **Next Workout Card:** Shows the next scheduled day in their active split with one-tap **"Start workout"**.
- **Muscle Map & Rank Preview:** 7-day trained muscle groups preview + current rank on the gym leaderboard.
- **Live Gym Crowd Meter ("How busy is it?"):** Hourly bar chart showing usual vs. current gym crowd so members can pick less crowded hours.
- **Today's Food Summary:** Quick view of calories & protein logged today (if Food feature flag is enabled).
- **Floating "Check in" Button (`/m/scan`):** Instant access to the camera QR scanner.

#### 2. QR Check-in Scanner (`/m/scan` and `/c`)
- Opens rear phone camera (`jsQR`) over HTTPS.
- Member points at the reception tablet's rotating QR code → instant check-in with haptic vibration confirmation.
- Prevents duplicate same-day check-ins, rejects expired (>30s) QR codes, and requires an active membership plan.

#### 3. Training & Live Workout Logger (`/m/train/*`)
- **Split Library (`/m/train/library`):** Choose from 7 ready-made workout splits (beginner to heavy strength) or use the split assigned by their gym trainer.
- **Custom Split Editor (`/m/train/edit`):** Add/remove/reorder days, exercises, sets, and reps.
- **Live Workout Mode (`/m/train/live`):** Log weight (kg) and reps set-by-set with rest timer, calculate total volume lifted, and generate a **shareable workout summary card**.
- **Personal Records & History (`/m/train`):** Displays best lifts (PRs in kg) and recent workouts with volume comparison bars.

#### 4. Indian Nutrition & Water Tracker (`/m/eat`)
- **Personal Setup:** Calculates daily calorie & protein targets based on goal, body stats, and Indian food preference (`Vegetarian`, `Veg with eggs`, `Non-veg`, `Jain`).
- **Meal Plan & Food Logging:** Built-in Indian food database; log meals and track calories, protein, carbs, and fats against daily targets.
- **Water Tracker:** One-tap glass counter for daily hydration.

#### 5. Group Classes (`/m/classes`)
- View the next 7 days of scheduled gym classes with trainer name, duration, and remaining spots.
- **One-Tap Book / Cancel:** Automatically handles full classes via a **Waitlist** — if someone cancels, the next waitlisted member is auto-promoted and notified (`class_spot`).

#### 6. Progress, Badges & Leaderboard (`/m/progress`)
- **Interactive Muscle Body Map:** Highlights which of the 10 muscle groups were trained in the last 7 days with set counts.
- **Achievement Badges:** Unlockable milestone badges with live progress bars.
- **Gym Attendance Leaderboard:** Opt-in monthly ranking of most days checked in at the gym (can join/leave anytime).
- **Body Weight Tracker:** Log daily weight (kg) with a visual trend line chart and total kg change.

#### 7. Profile, Membership, Referrals & Bills (`/m/me`)
- **Membership Card:** Active plan name, days remaining progress bar, and expiry date.
- **Bring a Friend (Referrals):** Personal referral code + one-tap shareable invite link (`/g/<gym-code>?ref=<code>`) + count of friends joined.
- **Push Notifications Toggle:** Turn on/off real-time phone notifications (plan renewals, receipts, class waitlist promotions, win-back).
- **Submit a Review:** Rate the gym (1–5 stars) with optional public consent.
- **Bills & Invoices:** View last 12 invoices with Paid/Due status and clickable GST invoice view (`/invoice/[id]`).
- **Security (`/account`) & Logout.**

---

## 7. Public / Walk-in Lead Flow (`/g/<gym-code>`) & WhatsApp Bot

- **Public Gym Page (`https://gym.200-141-1-187.sslip.io/g/<gym-code>`):**
  - Displays gym name, address, timings, and available free trial slots.
  - Prospects enter Name, Mobile, Fitness Goal, and pick a Free Trial slot (or request a callback).
  - Supports `?via=qr` (for printed gym standees/posters) and `?ref=<code>` (for member referrals).
  - Automatically creates a scored lead in `/leads` and a booking in `/trials`.
- **Inbound WhatsApp Auto-Reply Bot** *(when Meta Cloud API is connected in Automatic mode)*:
  - Replies to `MENU` with interactive buttons: **Fees**, **Timings**, **Location**, **Book a free trial**.
  - Prospects can pick an open trial slot directly inside WhatsApp, which creates a lead & books the trial automatically.
  - Replies to `STOP` to opt out of automated WhatsApp messages.

---

## 8. Automated Background Jobs & Notifications (Runs 24/7)

The background worker (`gym-app-worker-1`) automatically schedules and delivers messages (via **Web Push** and/or **Meta WhatsApp Cloud API** with deduplication & automatic retries):

| Trigger | Recipient | Channel |
| :--- | :--- | :--- |
| Member added (`gym_welcome`) | New Member | Push + WhatsApp (if opted in) |
| Payment recorded / Razorpay paid (`gym_receipt`) | Member | Push + WhatsApp |
| Membership ending in 7, 3, or 0 days (`gym_renewal`) | Member | Push + WhatsApp |
| Free trial tomorrow (`gym_trial`) | Prospect | WhatsApp |
| Active member absent 10–20 days (`gym_winback`) | Member | Push + WhatsApp |
| Member hits 12+ check-ins & gym has review link (`gym_review`) | Member | Push + WhatsApp |
| Promoted from class waitlist (`class_spot`) | Member | Push + WhatsApp |
| Daily 9:00 PM summary (`gym_summary`) | Gym Owner(s) | Push + WhatsApp |
