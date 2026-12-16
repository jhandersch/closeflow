import assert from "node:assert/strict";
import test from "node:test";
import {
  createFeedbackToken,
  FEEDBACK_TOKEN_TTL_MS,
  verifyFeedbackToken,
  isFeedbackSigningConfigured,
} from "../src/lib/feedbackToken.ts";

test("feedback tokens bind a public link to exactly one workspace", () => {
  const now = 1_700_000_000_000;
  const token = createFeedbackToken(
    "8b4d3c20-3e7c-4f2d-9b75-8e40ac1c75b1",
    "test-signing-secret",
    now,
  );

  assert.equal(
    verifyFeedbackToken(
      "8b4d3c20-3e7c-4f2d-9b75-8e40ac1c75b1",
      token,
      "test-signing-secret",
      now,
    ),
    true,
  );
  assert.equal(
    verifyFeedbackToken(
      "52b7dfd4-bd7a-4de3-9b9e-9a35650e1d29",
      token,
      "test-signing-secret",
      now,
    ),
    false,
  );
  assert.equal(
    verifyFeedbackToken(
      "8b4d3c20-3e7c-4f2d-9b75-8e40ac1c75b1",
      `${token.slice(0, -1)}x`,
      "test-signing-secret",
      now,
    ),
    false,
  );
  assert.equal(
    verifyFeedbackToken(
      "8b4d3c20-3e7c-4f2d-9b75-8e40ac1c75b1",
      token,
      "test-signing-secret",
      now + FEEDBACK_TOKEN_TTL_MS,
    ),
    false,
  );
});

test("default feedback signing requires its own configured secret", () => {
  const previous = process.env.FEEDBACK_SIGNING_SECRET;
  try {
    delete process.env.FEEDBACK_SIGNING_SECRET;
    assert.equal(isFeedbackSigningConfigured(), false);
    assert.throws(() => createFeedbackToken("workspace"), /not configured/);
    process.env.FEEDBACK_SIGNING_SECRET = "local-test-signing-secret-with-32-characters";
    assert.equal(isFeedbackSigningConfigured(), true);
    const token = createFeedbackToken("workspace");
    assert.equal(verifyFeedbackToken("workspace", token), true);
  } finally {
    if (previous === undefined) delete process.env.FEEDBACK_SIGNING_SECRET;
    else process.env.FEEDBACK_SIGNING_SECRET = previous;
  }
});
