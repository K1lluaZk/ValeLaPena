export type VerdictStatus = 'buy' | 'depends' | 'avoid';
export type DeviceCategory = 'Gama alta' | 'Gama media' | 'Económico' | 'Por clasificar';
export type Currency = 'USD' | 'DOP';
export interface DeviceAlternative { id: string; name: string; reason: string }
export interface EditorialReview { reviewedAt: string; priceSource: string; supportSource: string }
export interface Device {
  id: string; brand: string; model: string; releaseYear: number; category: DeviceCategory; imageUrl: string;
  pricing: { launchPriceUsd: number; currentNewUsd: number; currentRefurbishedUsd: number; fairPriceMaxUsd: number };
  pricingKnown?: boolean;
  support: { osUpdatesUntil: number; securityUpdatesUntil: number; has5G?: boolean };
  supportKnown?: boolean;
  specsSummary: { screen: string; processor: string; ram: string; baseStorage: string; battery: string };
  scores: { dailyUse: number; gaming: number; cameras: number; batteryLife: number; valueForMoney: number };
  scoresKnown?: boolean;
  dataSource?: 'mobileapi' | 'local';
  apiDeviceId?: number;
  review?: EditorialReview;
  verdict: { status: VerdictStatus; badge: string; headline: string; pros: string[]; cons: string[]; alternatives: DeviceAlternative[] };
  weeklyInterest?: number;
}
export type UseProfile = 'dailyUse' | 'gaming' | 'cameras' | 'batteryLife';
