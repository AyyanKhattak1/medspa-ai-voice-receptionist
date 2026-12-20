/**
 * Service pricing & duration lookup table.
 * Used for dynamic revenue calculation across the dashboard.
 */

export interface ServicePricingInfo {
  price: number;
  durationMinutes: number;
}

export const SERVICE_PRICING: Record<string, ServicePricingInfo> = {
  'botox': { price: 350, durationMinutes: 45 },
  'hydrafacial': { price: 200, durationMinutes: 60 },
  'massage': { price: 150, durationMinutes: 60 },
  'default': { price: 250, durationMinutes: 45 },
};

/**
 * Returns pricing and duration for a given service name with fuzzy matching fallback.
 */
export function getServicePrice(serviceName: string | null | undefined): ServicePricingInfo {
  if (!serviceName) return SERVICE_PRICING['default'];

  const norm = serviceName.trim().toLowerCase();

  // Direct match
  if (SERVICE_PRICING[norm]) {
    return SERVICE_PRICING[norm];
  }

  // Partial / keyword match (e.g. "Botox Treatment", "Full Body Massage", "Signature HydraFacial")
  for (const [key, info] of Object.entries(SERVICE_PRICING)) {
    if (key !== 'default' && norm.includes(key)) {
      return info;
    }
  }

  return SERVICE_PRICING['default'];
}
