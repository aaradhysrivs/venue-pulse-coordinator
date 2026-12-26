# CrowdPulse

**Real-time event crowd-density and wait-time rebalancing dashboard.**

CrowdPulse is a live-ops platform built for event organizers and venue coordinators to monitor zone occupancy, track wait times, and actively rebalance crowds across large venues before bottlenecks form.

**Live Demo:** [https://venue-pulse-coordinator.vercel.app/](https://venue-pulse-coordinator.vercel.app/)

---

## Key Features

- **Live Zone Density Monitoring:** Track current occupancy, max capacity, and density percentages across venue zones (e.g., Main Stage, Food Court, Gate A, Restrooms, Merch Booth) in real time.
- **Wait-Time Tracking & Crowd Trends:** Monitor estimated wait times alongside rising, stable, or falling trend indicators to spot congestion early.
- **Actionable Rebalancing Recommendations:** Get suggested operational actions—such as redirecting incoming attendees to alternate gates, opening overflow lanes, or sending low-wait alerts to underutilized areas.
- **Responsive Live-Ops UI:** Smooth transitions and an intuitive dashboard layout designed for quick decision-making during high-pressure live events.

---

## Tech Stack

- **Framework:** Next.js (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Animations:** Framer Motion
- **Icons:** Lucide Icons
- **Backend & Database:** Supabase
- **Deployment:** Vercel

---

## Getting Started

### Prerequisites

- Node.js 18+
- npm / pnpm / yarn
- A Supabase project (URL and anon key)

### Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd crowdpulse
