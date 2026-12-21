import { apiClient } from "./client";

const q = (establishmentId) => (establishmentId ? `?establishmentId=${establishmentId}` : "");

// موافقات العملاء على قنوات الإشعارات + الإرسال المشروط بالموافقة + سجل التسليم
export const customerNotificationsApi = {
  listConsents: (establishmentId) => apiClient.get("/customer-notifications/consents", { establishmentId }),
  saveConsent: (customerId, payload, establishmentId) =>
    apiClient.put(`/customer-notifications/consents/${customerId}${q(establishmentId)}`, payload),
  dispatch: (payload, establishmentId) => apiClient.post(`/customer-notifications/dispatch${q(establishmentId)}`, payload),
  listLogs: (establishmentId, status) => apiClient.get("/customer-notifications/logs", { establishmentId, status }),
};
