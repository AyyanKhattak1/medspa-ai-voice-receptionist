import type { Metadata } from 'next';
import './globals.css';
import '@radix-ui/themes/styles.css';

import { SupabaseRealtimeProvider } from '@/providers/SupabaseRealtimeProvider';
import EscalationAlertModal from '@/components/EscalationAlertModal';
import { Theme } from '@radix-ui/themes';

import { TooltipProvider } from '@/components/ui/tooltip';

export const metadata: Metadata = {
  title: 'MedSpa Dashboard',
  description: 'MedSpa AI-powered front desk & escalation management',
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased selection:bg-emerald-500/30 selection:text-emerald-200">
        <Theme appearance="dark" accentColor="jade" grayColor="slate" panelBackground="translucent">
          <TooltipProvider delayDuration={150}>
            <SupabaseRealtimeProvider>
              {children}
              <EscalationAlertModal />
            </SupabaseRealtimeProvider>
          </TooltipProvider>
        </Theme>
      </body>
    </html>
  );
}

