# AI Front Desk Voice Receptionist (Medical Spas)

A production, full-stack autonomous voice receptionist built with **Vapi**, **n8n**, **Supabase (PostgreSQL + Realtime)**, and a **Next.js (TypeScript) admin dashboard**. Handles inbound phone calls 24/7, checks live calendar availability, manages bookings, escalates edge cases, and streams real-time call transcripts and analytics to a custom dashboard.

## Architecture

```text
Inbound Caller
      │
      ▼
   [ Vapi ]  ──(Tool Calling / JSON Webhooks)──▶  [ n8n Orchestration Layer ]
      │                                                   │
      │ (End-of-call webhook)                             ├── Check Slot Availability
      ▼                                                   ├── Book Appointment
[ Call Logger ]                                           ├── Reschedule Appointment
  ├─ Extract Call Data                                    ├── Cancel Appointment
  ├─ Llama API (structured entity parsing)                └── Escalate Call
  └─ Upsert to Supabase
      │
      ▼
[ Supabase (PostgreSQL + Realtime) ] ◀──(Live Sync)── [ Next.js Admin Dashboard ]
```

## Repository Structure

```text
medspa-ai-voice-receptionist/
├── README.md
├── .gitignore
├── .env.example
├── dashboard/              # Next.js + TypeScript real-time admin dashboard
├── n8n-workflows/          # 6 sanitized, importable n8n workflow JSONs
├── vapi-config/            # Assistant config, system prompt & 5 tool schemas
├── database/               # PostgreSQL schema.sql & demo seed.sql
└── assets/                 # Workflow and dashboard preview screenshots
```

## Core Components

### 1. n8n Orchestration (`n8n-workflows/`)
* **`call-logger.json`:** Triggered via POST webhook when a call ends. Extracts call metadata, filters payloads conditionally, parses caller details via Llama inference, upserts the call log and full transcript into Supabase, and responds to the webhook.
* **`check-slot-availability.json`:** Queries live calendar availability during the call and returns open time slots.
* **`book-appointment.json`:** Validates requested slots and creates bookings.
* **`reschedule-appointment.json`:** Modifies existing appointments with live conflict checking.
* **`cancel-appointment.json`:** Handles cancellations and frees up calendar slots.
* **`escalate-call.json`:** Flags and routes urgent or complex caller requests to human staff.

### 2. Vapi Configuration (`vapi-config/`)
* **`assistant-config.json`:** Core assistant, model, voice, and transcriber settings.
* **`system-prompt.md`:** Guardrails, conversational tone, and booking rules.
* **`tool-schemas.json`:** All 5 JSON function-calling schemas mapped to the n8n webhooks.

### 3. Admin Dashboard (`dashboard/`)
Built with **Next.js (App Router), TypeScript, Tailwind CSS, and Supabase Realtime**, providing a live command center for clinic staff to monitor AI calls, manage schedules, and handle escalations without refreshing the page.

#### Key Features & Modules
* **Real-Time Sync (`providers/SupabaseRealtimeProvider.tsx`):** Subscribes to live PostgreSQL changes in Supabase so incoming calls, new bookings, and escalations update immediately across the UI.
* **Call Analytics & KPIs (`KpiMetricsBar.tsx`, `AICallPerformance.tsx`):** Tracks live call volume, booking conversions, and overall AI receptionist performance.
* **Call Logs & Transcript Viewer (`CallLogsViewer.tsx`, `CallDetailsDrawer.tsx`):** Displays searchable call logs with a slide-out drawer for full conversation transcripts, extracted caller details, and call outcomes.
* **Scheduling & Calendar Management (`AppointmentsTable.tsx`, `LiveCalendarView.tsx`, `SlotAvailability.tsx`):** Manages booked, rescheduled, and cancelled appointments alongside real-time open slot availability.
* **Escalation Alerts & SMS Follow-Up (`EscalationAlertModal.tsx`, `EscalationListModal.tsx`, `UrgentEscalationModal.tsx`, `SendSmsModal.tsx`):** Triggers real-time alerts for urgent or complex caller requests and lets staff send outbound SMS follow-ups directly from the dashboard.
* **Custom Hooks & Utilities (`lib/`):**
  * `useCallLogs.ts` — Fetches and manages call log state from Supabase.
  * `useN8nWebhooks.ts` — Triggers n8n automation webhooks from dashboard actions (e.g., manual SMS or escalation handling).
  * `supabaseClient.ts` — Configured Supabase client instance.
  * `constants/pricing.ts` & `utils/formatDate.ts` — Service pricing definitions and consistent timestamp formatting.

#### Dashboard Directory Structure
```text
dashboard/
├── app/                    # Next.js App Router pages & global styles
├── components/             # Modular UI views, modals, drawers & shadcn/ui tooltips
├── lib/                    # Supabase client, custom hooks, pricing & date utilities
└── providers/              # Supabase Realtime context provider
```

### 4. Database (`database/`)
* **`schema.sql`:** Full PostgreSQL table definitions for Supabase.
* **`seed.sql`:** Sample call logs, transcripts, and appointments for instant local demoing.

## Screenshots

### Dashboard

![Dashboard 1](assets/dashboard/dashboard1.png)
![Dashboard 2](assets/dashboard/dashboard2.png)
![Dashboard 3](assets/dashboard/dashboard3.png)
![Dashboard 4](assets/dashboard/dashboard4.png)

### n8n Workflows

![Call Logger Workflow](assets/calllogger.png)
![Check Slot Availability Workflow](assets/checkslotavailability.png)
![Book Appointment Workflow](assets/bookappointment.png)
![Reschedule Appointment Workflow](assets/rescheduleappointment.png)
![Cancel Appointment Workflow](assets/cancelappointment.png)
![Escalate Call Workflow](assets/escalatecall.png)

## Quick Start

### 1. Database (Supabase)
1. Create a new Supabase project.
2. Open the **SQL Editor** and run `database/schema.sql`.
3. Optionally run `database/seed.sql` to populate the dashboard with realistic demo calls and appointments.

### 2. n8n Workflows
1. Import all 6 JSON files from `n8n-workflows/` into your n8n instance.
2. Configure your own credentials for Supabase, your calendar provider, and your LLM endpoint (replacing placeholder keys/URLs).

### 3. Vapi Assistant
1. Create an assistant in Vapi and load `vapi-config/system-prompt.md`, `vapi-config/assistant-config.json`, and `vapi-config/tool-schemas.json`.
2. Replace the placeholder webhook URLs with your live n8n production endpoints.

### 4. Admin Dashboard
```bash
cd dashboard
npm install
cp .env.example .env.local
# Fill in your Supabase URL, anon key, and n8n webhook URLs in .env.local
npm run dev
```

---
*Built by [Muhammad Ayan Khalid](https://github.com/AyyanKhattak1) · [LinkedIn](https://www.linkedin.com/in/ayan-khalid-93170039b)*
