import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { generateToken } from "./utils.js";

test("generateToken creates a verifiable JWT", () => {
  process.env.JWT_SECRET = "test-secret";
  const token = generateToken("user-123");
  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  assert.equal(decoded.userId, "user-123");
  assert.equal(typeof decoded.iat, "number");
});
