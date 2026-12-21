import { apiClient } from "./client";

const q = (establishmentId) => (establishmentId ? `?establishmentId=${establishmentId}` : "");

// شرائح الولاء (Bronze/Silver/...) + تعديلات النقاط اليدوية المعتمدة
export const loyaltyApi = {
  listTiers: (establishmentId) => apiClient.get("/loyalty/tiers", { establishmentId }),
  saveTiers: (tiers, establishmentId) => apiClient.put(`/loyalty/tiers${q(establishmentId)}`, { tiers }),
  evaluate: (payload, establishmentId) => apiClient.post(`/loyalty/tiers/evaluate${q(establishmentId)}`, payload || {}),
  listAdjustments: (establishmentId) => apiClient.get("/loyalty/adjustments", { establishmentId }),
  adjust: (payload, establishmentId) => apiClient.post(`/loyalty/adjustments${q(establishmentId)}`, payload),
};
