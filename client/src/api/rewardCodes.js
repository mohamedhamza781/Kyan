import { apiClient } from "./client";

const q = (establishmentId) => (establishmentId ? `?establishmentId=${establishmentId}` : "");

// أكواد الجوائز: إصدار (خصم نقاط كاملة) ← استبدال / إلغاء / انتهاء
export const rewardCodesApi = {
  list: (establishmentId, status) => apiClient.get("/reward-codes", { establishmentId, status }),
  issue: (payload, establishmentId) => apiClient.post(`/reward-codes/issue${q(establishmentId)}`, payload),
  redeem: (payload, establishmentId) => apiClient.post(`/reward-codes/redeem${q(establishmentId)}`, payload),
  cancel: (id, payload, establishmentId) => apiClient.post(`/reward-codes/${id}/cancel${q(establishmentId)}`, payload || {}),
  expireDue: (establishmentId) => apiClient.post(`/reward-codes/expire-due${q(establishmentId)}`, {}),
  getPolicy: (establishmentId) => apiClient.get("/reward-codes/policy", { establishmentId }),
  savePolicy: (payload, establishmentId) => apiClient.put(`/reward-codes/policy${q(establishmentId)}`, payload),
};
