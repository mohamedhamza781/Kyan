import { apiClient } from "./client";

// اشتراكات المنشآت: خطط + اشتراك/تجديد (يدوي معتمد) + فحص دورة الحياة (سماح ← تعليق)
export const subscriptionsApi = {
  plans: () => apiClient.get("/subscriptions/plans"),
  savePlan: (tier, payload) => apiClient.put(`/subscriptions/plans/${tier}`, payload),
  listAll: () => apiClient.get("/subscriptions"),
  mine: (establishmentId) => apiClient.get("/subscriptions/mine", { establishmentId }),
  subscribe: (payload) => apiClient.post("/subscriptions/subscribe", payload),
  evaluate: (establishmentId) => apiClient.post("/subscriptions/evaluate", establishmentId ? { establishmentId } : {}),
};
