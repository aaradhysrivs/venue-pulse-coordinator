# CrowdPulse

**Real-time crowd balancing, live venue operations, and two-way attendee guidance — with zero extra venue hardware.**

CrowdPulse connects event organizers and attendees inside one synchronized web app. Organizers spot bottlenecks on a live crowd-flow map, dispatch staff, send mandatory announcements, and issue blue **Vouchers** to pull crowds toward calmer zones—while attendees get clear "Smart Move" recommendations, live wait times, interactive voucher passes, and instant vibe feedback right from their phones.

- **Live App:** https://venue-pulse-coordinator-7h9u.vercel.app
- **Repository:** https://github.com/aaradhysrivs/venue-pulse-coordinator
- **Built by:** Team Spectacles — Aaradhy Srivastava, Vaibhav Tripathi, and Yatharth Devangan

---

## Table of Contents

- [What CrowdPulse Solves](#what-crowdpulse-solves)
- [Three Distinct Visual Experiences](#three-distinct-visual-experiences)
- [Complete Feature Guide](#complete-feature-guide)
  - [Public Landing Page (`/`)](#1-public-landing-page-)
  - [Authentication & Built-In Demo Mode (`/login`)](#2-authentication--built-in-demo-mode-login)
  - [Events Hub (`/events`)](#3-events-hub-events)
  - [Organizer Command Console (`/events/$id`)](#4-organizer-command-console-eventsid)
  - [Attendee Live Companion (`/attendee/$id`)](#5-attendee-live-companion-attendeeid)
  - [Post-Event Audit Report (`/events/$id/report`)](#6-post-event-audit-report-eventsidreport)
  - [Installable PWA Support](#7-installable-pwa-support)
- [How Everything Connects](#how-everything-connects)
- [Routes Overview](#routes-overview)
- [Try the Two-Window Live Demo](#try-the-two-window-live-demo)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started Locally](#getting-started-locally)
- [Deployment](#deployment)
- [Security, Accessibility & Print Design](#security-accessibility--print-design)
- [Roadmap](#roadmap)
- [Team](#team)

---

## What CrowdPulse Solves

At concerts, college fests, conferences, and large venues, queues rarely build up evenly. One entry gate or food stall jams up while an alternative zone ten steps away sits half empty—usually because staff react late and attendees have no live visibility.

CrowdPulse addresses this without cameras, Bluetooth beacons, or custom turnstiles:

1. **Detect bottlenecks live:** Track stress percentages and wait times across every venue zone (2 to 10+ zones, including custom destinations).
2. **Rebalance proactively:** Turn rising congestion into one-click dispatch recommendations and targeted blue **Vouchers** that nudge foot traffic toward calmer zones.
3. **Close the loop with attendees:** Deliver mandatory broadcasts, real-time "Smart Move" directions, Pulse Checks, and ephemeral vibe signals directly on attendees' devices.
4. **Keep a clean audit trail:** Lock ended events and export print-ready PDF reports covering audit rows, dispatches, and attendee feedback.

---

## Three Distinct Visual Experiences

CrowdPulse automatically switches themes based on who is using it and which route is open—using smooth CSS transitions and the browser **View Transitions API** (circular radial reveal when changing themes on supporting browsers).

| Experience | Route(s) | Visual World | Design Purpose |
| --- | --- | --- | --- |
| **Public Showcase** | `/` | **Concert Stage at Midnight** — Deep obsidian (`#07070B`), perspective grid, subtle film grain, scroll-shifting neon orbs (violet → amber/coral → cyan/emerald → indigo-blue) | Explains CrowdPulse immediately with interactive mini-demos and zero backend calls |
| **Organizer Console** | `/login`, `/events` (organizer), `/events/$id` | **Mood-Reactive Tactical Glass** — Deep obsidian/charcoal (`#09090D`), frosted dark cards, purple accents (`#8B5CF6`), ambient perimeter aura that shifts toward coral-amber as peak stress rises | High-focus command center for rapid monitoring and dispatch |
| **Attendee Companion** | `/attendee/$id` & `/events` (attendee role) | **Sunlit Festival Glass** — Airy sky canvas (`#F2F8FC`), drifting pastel teal/sky/indigo orbs, frosted translucent white cards, crisp `#0F172A` text, teal/emerald accents (`#0D9488` / `#059669`) | Easy to read outdoors on mobile screens and visually unmistakable from the organizer console |

---

## Complete Feature Guide

### 1. Public Landing Page (`/`)
Built to load instantaneously for first-time visitors with **zero Supabase authentication or database queries** on `/`:

- **Playable Mini Crowd-Flow Playground:** An interactive local-state SVG venue map right in the hero with **Simulate Rush** (floods Main Gate with amber-coral particles and spikes wait times) and **Auto-Balance** (fires emerald/blue reroute bursts while wait times roll down).
- **Draggable "Two Worlds" Split Slider:** Drag a glowing vertical divider left and right (pointer and keyboard supported) to compare the dark **Organizer Tactical Glass** view against the bright **Attendee Sunlit Festival Glass** view inside one frame.
- **Interactive Bento Feature Grid:** Cursor-tracking `SpotlightCard` tiles showcasing:
  - Pulsing Live Flow Radar rings
  - Hover/tap rolling wait-time counters (`18m` ↔ `4m`)
  - Interactive 3D-tilt **Blue Voucher** preview with diagonal holographic foil sheen and replayable **Slide-to-Claim**
  - Local **Live Vibe Bubbles** (**Chill**, **Vibing**, **Packed**)
  - Mandatory broadcast & PDF audit previews
  - `Ctrl+K` Ops Command Palette & optional Web Audio cues
- **Scroll-Linked Polish:** Top rainbow scroll-progress rail, edge-masked marquee ticker ribbon, honest architecture strip (`2` Synchronized Worlds · `0` Hardware Sensors Needed · `3` Steps to Rebalance), floating bottom pill dock after scrolling past the hero, Team Spectacles spotlight cards, and direct **Sign In** links to `/login`.

### 2. Authentication & Built-In Demo Mode (`/login`)
- Email/password sign-in powered by **Supabase Auth** via the shared `<AuthControls />` bar.
- One-click demo buttons for instant testing and evaluation:
  - **Try Demo Organizer** (`demo@example.com`)
  - **Try Demo Attendee** (`attendee@example.com`)
- Automatically redirects unauthenticated visitors away from protected organizer views (`/events`) to `/login`.

### 3. Events Hub (`/events`)
- Lists active and ended events with automatic theme switching based on the signed-in user's role (`organizer` vs. `attendee`).
- Animated status filter tabs using a shared-element spring pill (`layoutId`).
- Event cards wrapped in cursor-tracking `SpotlightCard` borders.
- **Delete Event** action and **`ended` event lock**, keeping concluded events read-only while preserving access to their final audit reports.

### 4. Organizer Command Console (`/events/$id`)
The real-time operations workspace for venue leads:

- **Mood-Reactive Perimeter Aura:** Subtle ambient edge lighting reacts to the event's `peakStress` value—cool violet/indigo when calm, shifting toward amber around 70–84%, and coral-amber when any zone crosses 85%.
- **Living Crowd Flow Map (`CrowdFlowMap`):**
  - Dynamic inline SVG topology map that automatically lays out **any** event's zones (2 to 10+, including custom destinations) without hardcoded venue names.
  - Pulsing stress-colored zone nodes (emerald → cyan → amber → coral/red) with animated wait-time labels.
  - Curved cubic paths carrying glowing particle streams whose speed, density, and color reflect crowd pressure.
  - **Reroute burst animation:** Applying a dispatch action or claiming a voucher shoots glowing emerald/blue particles along the path from the congested zone toward the calmer target zone.
  - Clicking any zone node smoothly scrolls to and highlights that zone card with a clean concentric circular halo (no boxy focus outlines).
- **Live Demo · Auto-Flow:** Built-in simulation mode triggered via **Launch Live Demo** that drifts zone stress levels automatically every ~3.8 seconds, with a glowing shimmer border and instant **Auto-Flow: Active / Paused** toggle.
- **Rolling Mechanical Digits (`RollingNumber`):** Vertical odometer-style digit transitions (`tabular-nums`) for stress percentages, wait minutes, and summary KPIs so live updates glide smoothly without horizontal layout jitter.
- **Dynamic Zone Reordering:** Zone cards glide smoothly via `motion` `layout` animations when stress rankings shift, highlighting newly updated zones with a brief emerald pulse.
- **Recommended Actions & Smart Surge Dispatch:** Actionable rebalancing prompts slide in/out with `AnimatePresence`. Clicking **Apply** logs the movement to `dispatch_logs`, displays a live staff-movement banner, and triggers the flow-map particle burst.
- **Custom Destination Zones:** Add custom venue destinations beyond default presets—picked up automatically by the flow map and rebalancing logic.
- **Blue Vouchers:** Issue zone-linked crowd incentives to relieve pressure on crowded zones. Displayed across the UI with blue styling and **"Voucher"** wording (backed internally by the `"FLASH_VOUCHER"` identifier).
- **Mandatory Info Broadcasts:** Publish pinned `info` announcements that appear on attendee screens with a **Mandatory** badge and no dismiss (`×`) button so critical instructions stay visible.
- **Pulse Checks & Organizer Replies:** Receive live attendee mood submissions and reply directly using dedicated **Save Comment** and **Save & Broadcast** controls positioned under each comment box.
- **Live Vibe Stream:** Receives ephemeral floating reaction bubbles sent by attendees in real time over Supabase Realtime Broadcast (no database writes).
- **`Ctrl+K` / `Cmd+K` Ops Command Palette:** Keyboard-driven frosted launcher (arrow keys, Enter, Esc) with fuzzy search to jump to any zone, pause/resume **Auto-Flow**, open Broadcasts, navigate to `/report`, toggle Sound FX, or return to `/events`.
- **Optional Web Audio Sound Effects (`soundFx.ts`):** Native browser Web Audio API cues (zero external MP3 files), **muted by default** with preference saved in `localStorage`:
  - Soft low sonar ping for urgent Pulse Checks or high-stress surges
  - Crisp subtle click when applying dispatches or opening `Ctrl+K`
  - Gentle rising chime when a voucher is claimed

### 5. Attendee Live Companion (`/attendee/$id`)
A bright, thumb-friendly mobile companion synced live with the Organizer Console:

- **Dynamic "Smart Move" Hero Card (`SmartMoveCard`):** Automatically computes and highlights the calmest open zone right now—flagging when an active blue **Voucher** is attached—and morphs smoothly as live conditions shift.
- **Compact Live Radar Preview:** Read-only version of `CrowdFlowMap` giving attendees instant visual awareness of crowded vs. open areas.
- **Holographic 3D-Tilt Blue Vouchers (`HoloVoucherCard`):**
  - Collectible wallet-style passes that tilt smoothly in 3D via `motion` springs with a diagonal foil sheen tracking cursor movement.
  - Tactile **Slide-to-Claim** gesture (`touch-action: none` on the thumb, keyboard/click-accessible fallback) that triggers the claim handler, fires a radial spark burst, and morphs into a perforated claimed pass with code stamp and checkmark.
- **Mandatory Broadcasts:** Displays pinned `info` broadcasts with a **Mandatory** label that cannot be dismissed, keeping safety or routing updates anchored on screen.
- **Pulse Checks & Comments:** Tactile spring-tap mood check buttons and written feedback with **Save Comment**.
- **Floating Live Vibe Stream (`LiveVibeStream`):** Quick taps for **Chill**, **Vibing**, **Packed**, and **Need Help** send translucent glowing reaction bubbles floating up both the Attendee and Organizer screens via Supabase Realtime Broadcast (`event-vibes:<eventId>`, capped locally for smooth mobile performance and falling back cleanly when offline).

### 6. Post-Event Audit Report (`/events/$id/report`)
- Consolidated summary of ended (or active) event audit rows, dispatch logs, and attendee feedback cards.
- Dedicated **`@media print`** stylesheet disables ambient orbs, film grain, floating bubbles, backdrop blurs, transitions, and interactive overlays so browser **Print → Save as PDF** (`Ctrl + P`) outputs crisp, dark-on-white documents with zero clipped cards or blank faded rows.

### 7. Installable PWA Support
Structured for mobile home-screen installation without interfering with TanStack Start / Nitro SSR:

- `public/manifest.webmanifest` defining standalone display, app icons (`192×192`, `512×512`, maskable `512×512`, Apple touch icon), and theme metadata.
- `public/sw.js` + `public/offline.html`: precaches only the lightweight static shell, manifest, and icons; uses network-first navigation falling back to `/offline.html`; **never caches Supabase API/Auth/Realtime requests or authenticated HTML routes**.
- `InstallAppButton`: handles Chrome/Edge `beforeinstallprompt` cleanly, hides automatically in standalone mode, and supports dismissal via `localStorage` (iOS Safari installs via **Share → Add to Home Screen**).

---

## How Everything Connects

```text
  ┌──────────────────────────┐        ┌──────────────────────────┐
  │    Public Landing (/)    │        │     Login (/login)       │
  │  Pure local state demos  │───────▶│  Supabase Auth + Demo    │
  │  Zero backend queries    │        │  Organizer / Attendee    │
  └──────────────────────────┘        └─────────────┬────────────┘
                                                    │
                    ┌───────────────────────────────┴───────────────────────────────┐
                    ▼                                                               ▼
  ┌──────────────────────────────────┐                            ┌──────────────────────────────────┐
  │ Organizer Console (/events/$id)  │                            │ Attendee Companion (/attendee/$id)│
  │ Mood-Reactive Tactical Glass     │                            │ Sunlit Festival Glass            │
  │ Flow Map • Auto-Flow • Ctrl+K    │                            │ Smart Move • 3D Slide Vouchers   │
  │ Dispatches • Broadcasts • Report │                            │ Pulse Checks • Vibe Stream       │
  └─────────────────┬────────────────┘                            └─────────────────┬────────────────┘
                    │                                                               │
                    └───────────────▶  Supabase (Auth, Postgres,  ◀─────────────────┘
                                       Realtime & Broadcast)
                                       • Live zone stress & wait sync
                                       • dispatch_logs & event_announcements
                                       • Ephemeral `event-vibes:<eventId>` channel
```

---

## Routes Overview

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Interactive landing page, mini crowd-flow playground, Two Worlds slider, features, Team Spectacles |
| `/login` | Public | Email/password login + **Try Demo Organizer** & **Try Demo Attendee** buttons |
| `/events` | Authenticated | Events hub with role-aware theme, status filters, Delete Event, and `ended` lock |
| `/events/$id` | Organizer | Live command console, CrowdFlowMap, Auto-Flow demo, Recommended Actions, broadcasts, vouchers, `Ctrl+K` palette |
| `/events/$id/report` | Organizer | Print-safe PDF audit report (`Ctrl + P`) |
| `/attendee/$id` | Attendee / Link | Sunlit Festival Glass companion, Smart Move card, radar preview, Slide-to-Claim blue vouchers, Pulse Checks, Vibe Stream |

---

## Try the Two-Window Live Demo

1. Open **https://venue-pulse-coordinator-7h9u.vercel.app** in a regular browser window, click **Sign In**, and choose **Try Demo Organizer**.
2. Open the same URL in an **Incognito** window, click **Sign In**, and choose **Try Demo Attendee**.
3. Open the active event in both windows side by side (Organizer on `/events/$id`, Attendee on `/attendee/$id`).
4. In Organizer, click **Launch Live Demo** and watch:
   - Zone stress percentages roll smoothly in both windows via **Auto-Flow**.
   - The Organizer perimeter aura shift warmer when a zone spikes past 85%.
   - Clicking **Apply** on a Recommended Action fire a particle reroute burst along `CrowdFlowMap`.
   - Clicking **Ctrl+K** (or **Cmd+K**) open the Ops Command Palette.
5. In Attendee, test:
   - The **Smart Move** card updating to the calmest zone.
   - Tilting and sliding a blue **Voucher** to claim it.
   - Tapping **Chill / Vibing / Packed** to float live vibe bubbles across both windows simultaneously.
   - Pinned `info` broadcasts remaining locked with their **Mandatory** badge.
6. When finished testing, click **Auto-Flow: Paused** (or close the Organizer tab) to stop background updates every ~3.8 seconds.
7. Open `/events/$id/report` on an `ended` event and press `Ctrl + P` to preview the clean white PDF export.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Framework & SSR** | React, TypeScript (strict, `noUncheckedIndexedAccess`), TanStack Start, TanStack Router (`defaultViewTransition`), Nitro SSR, Vite |
| **Styling & Effects** | Tailwind CSS, custom CSS keyframes, inline SVG film grain, ambient mesh gradients, CSS theme variables (`data-app-theme`), View Transitions API |
| **Animation & Media** | `motion` (`motion/react` — `layout`, `layoutId`, `AnimatePresence`, spring 3D tilt, `useScroll`), `@lottiefiles/dotlottie-react` (optional/swappable `.lottie` assets), Lucide Icons |
| **Backend & Realtime** | Supabase (PostgreSQL, Auth, Realtime DB subscriptions, Realtime Broadcast channels) |
| **Audio** | Native Web Audio API (`src/lib/soundFx.ts`, optional, zero external audio assets) |
| **Hosting & Tooling** | Vercel (CLI / Git integration), standalone Node server support via Nitro (`.output/server/index.mjs`) |

---

## Project Structure

```text
venue-pulse-coordinator/
├── .env                              # Local environment variables (gitignored)
├── .gitignore
├── package.json
├── tsconfig.json                     # Strict TypeScript (incl. noUncheckedIndexedAccess)
├── vite.config.ts                    # Vite + TanStack Start / Nitro configuration
├── vercel.json                       # Optional headers for sw.js & manifest.webmanifest
│
├── public/
│   ├── manifest.webmanifest          # PWA manifest (standalone mode, icons, theme colors)
│   ├── sw.js                         # Lightweight shell service worker (skips Supabase/auth routes)
│   ├── offline.html                  # Standalone offline fallback page
│   ├── icons/                        # icon-192, icon-512, maskable-512, apple-touch-icon
│   └── animations/                   # Local Lottie JSON / swappable .lottie assets
