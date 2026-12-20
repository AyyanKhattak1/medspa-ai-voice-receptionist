CREATE TABLE IF NOT EXISTS public.call_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    vapi_call_id text,
    phone text,
    caller_name text,
    customer_name text,
    patient_name text,
    name text,
    caller_phone text,
    customer_phone text,
    patient_phone text,
    caller_number text,
    metadata jsonb,
    outcome text,
    status text,
    action_required boolean,
    needs_human_followup boolean,
    duration_sec integer,
    duration_seconds integer,
    created_at timestamptz NOT NULL DEFAULT now(),
    summary text,
    transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
    cost numeric(10, 3)
);

CREATE TABLE IF NOT EXISTS public.appointments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_name text,
    customer_name text,
    patient_name text,
    name text,
    phone text,
    client_phone text,
    caller_phone text,
    patient_phone text,
    caller_number text,
    service_type text,
    service text,
    provider text,
    provider_name text,
    room text,
    room_id text,
    room_number text,
    start_time timestamptz,
    appointment_time timestamptz,
    date timestamptz,
    end_time timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'booked',
    cancellation_reason text,
    call_log_id uuid REFERENCES public.call_logs(id) ON DELETE SET NULL,
    call_id text
);

CREATE TABLE IF NOT EXISTS public.escalations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    patient_name text,
    patient_phone text,
    caller_name text,
    caller_phone text,
    client_name text,
    name text,
    phone text,
    caller_number text,
    treatment_name text,
    treatment_date timestamptz,
    reason text NOT NULL,
    status text NOT NULL DEFAULT 'open',
    resolved_at timestamptz,
    resolution_notes text,
    call_log_id uuid REFERENCES public.call_logs(id) ON DELETE SET NULL,
    call_id text
);

ALTER TABLE public.call_logs
    ADD COLUMN IF NOT EXISTS vapi_call_id text,
    ADD COLUMN IF NOT EXISTS phone text,
    ADD COLUMN IF NOT EXISTS caller_name text,
    ADD COLUMN IF NOT EXISTS outcome text,
    ADD COLUMN IF NOT EXISTS status text,
    ADD COLUMN IF NOT EXISTS action_required boolean,
    ADD COLUMN IF NOT EXISTS needs_human_followup boolean,
    ADD COLUMN IF NOT EXISTS duration_sec integer,
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS summary text,
    ADD COLUMN IF NOT EXISTS transcript jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS cost numeric(10, 3);

ALTER TABLE public.appointments
    ADD COLUMN IF NOT EXISTS client_name text,
    ADD COLUMN IF NOT EXISTS phone text,
    ADD COLUMN IF NOT EXISTS service_type text,
    ADD COLUMN IF NOT EXISTS provider text,
    ADD COLUMN IF NOT EXISTS provider_name text,
    ADD COLUMN IF NOT EXISTS room_number text,
    ADD COLUMN IF NOT EXISTS start_time timestamptz,
    ADD COLUMN IF NOT EXISTS end_time timestamptz,
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'booked',
    ADD COLUMN IF NOT EXISTS cancellation_reason text,
    ADD COLUMN IF NOT EXISTS call_log_id uuid,
    ADD COLUMN IF NOT EXISTS call_id text;

ALTER TABLE public.escalations
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS patient_name text,
    ADD COLUMN IF NOT EXISTS patient_phone text,
    ADD COLUMN IF NOT EXISTS caller_name text,
    ADD COLUMN IF NOT EXISTS caller_phone text,
    ADD COLUMN IF NOT EXISTS treatment_name text,
    ADD COLUMN IF NOT EXISTS treatment_date timestamptz,
    ADD COLUMN IF NOT EXISTS reason text,
    ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open',
    ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
    ADD COLUMN IF NOT EXISTS resolution_notes text,
    ADD COLUMN IF NOT EXISTS call_log_id uuid,
    ADD COLUMN IF NOT EXISTS call_id text;

CREATE INDEX IF NOT EXISTS call_logs_created_at_idx
    ON public.call_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS appointments_start_time_idx
    ON public.appointments (start_time);

CREATE INDEX IF NOT EXISTS appointments_status_idx
    ON public.appointments (status);

CREATE INDEX IF NOT EXISTS appointments_phone_idx
    ON public.appointments (phone);

CREATE INDEX IF NOT EXISTS escalations_status_created_at_idx
    ON public.escalations (status, created_at DESC);

CREATE INDEX IF NOT EXISTS escalations_patient_phone_idx
    ON public.escalations (patient_phone);
