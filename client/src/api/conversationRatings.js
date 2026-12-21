import { apiClient } from "./client";

export const conversationRatingsApi = {
  list: (establishmentId) => apiClient.get("/conversation-ratings", { establishmentId }),
};
