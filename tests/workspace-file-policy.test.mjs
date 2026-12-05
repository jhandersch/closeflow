import assert from "node:assert/strict";
import test from "node:test";

import { isSupportedWorkspaceFile } from "../src/lib/workspaceFilePolicy.ts";

const bytes = (values) => new Uint8Array(values);

test("accepts supported formats only when their content matches the extension", () => {
  assert.equal(isSupportedWorkspaceFile("brief.PDF", new TextEncoder().encode("%PDF-1.7\nbody\n%%EOF")), true);
  assert.equal(isSupportedWorkspaceFile("photo.png", bytes([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ...Array(25).fill(0),
    0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ])), true);
  assert.equal(isSupportedWorkspaceFile("photo.jpeg", bytes([0xff, 0xd8, 0xff, 0x00, 0xff, 0xd9])), true);
  assert.equal(isSupportedWorkspaceFile("notes.txt", new TextEncoder().encode("Notes\nÜberblick\t1")), true);
});

test("rejects spoofed, unsupported, binary and empty uploads", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7\nbody\n%%EOF");
  assert.equal(isSupportedWorkspaceFile("payload.png", pdf), false);
  assert.equal(isSupportedWorkspaceFile("payload.exe", bytes([0x4d, 0x5a, 0x90, 0x00])), false);
  assert.equal(isSupportedWorkspaceFile("payload.csv", new TextEncoder().encode("=HYPERLINK(\"https://example.invalid\")")), false);
  assert.equal(isSupportedWorkspaceFile("payload.txt", bytes([0xff, 0xfe, 0x00])), false);
  assert.equal(isSupportedWorkspaceFile("payload.txt", bytes([0x41, 0x00, 0x42])), false);
  assert.equal(isSupportedWorkspaceFile("empty.txt", new Uint8Array()), false);
});
