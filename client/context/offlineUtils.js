export const OFFLINE_QUEUE_KEY = "quickchat-offline-message-queue";

export const readOfflineQueue = () => {
  try {
    const queue = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || "[]");
    return Array.isArray(queue) ? queue : [];
  } catch {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
    return [];
  }
};

export const isNetworkError = (error) =>
  Boolean(
    !error.response &&
      (error.request || error.code === "ERR_NETWORK"),
  );
