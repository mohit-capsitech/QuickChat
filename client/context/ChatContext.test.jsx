// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";
import { isNetworkError, readOfflineQueue } from "./offlineUtils.js";

describe("offline message helpers", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("recognizes network errors without an HTTP response", () => {
    expect(isNetworkError({ request: {}, code: "ERR_NETWORK" })).toBe(true);
    expect(isNetworkError({ response: { status: 500 } })).toBe(false);
  });

  it("reads valid queued messages", () => {
    localStorage.setItem(
      "quickchat-offline-message-queue",
      JSON.stringify([{ clientId: "message-1" }]),
    );

    expect(readOfflineQueue()).toEqual([{ clientId: "message-1" }]);
  });

  it("drops malformed queue data", () => {
    localStorage.setItem("quickchat-offline-message-queue", "{invalid");

    expect(readOfflineQueue()).toEqual([]);
    expect(localStorage.getItem("quickchat-offline-message-queue")).toBeNull();
  });
});
