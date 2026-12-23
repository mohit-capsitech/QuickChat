import test from "node:test";
import assert from "node:assert/strict";
import Message from "./Messages.js";

test("messages default to sent delivery status", () => {
  const statusPath = Message.schema.path("deliveryStatus");

  assert.equal(statusPath.defaultValue, "sent");
  assert.deepEqual(statusPath.enumValues, ["sent", "delivered", "read"]);
});
