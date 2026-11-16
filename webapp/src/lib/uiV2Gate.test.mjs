import assert from "node:assert/strict";
import test from "node:test";

function parseUiV2Payload(data) {
  return {
    enabled: data?.enabled === true,
    mode: String(data?.mode || "off"),
  };
}

function resolveUiV2({ authenticated, api, timedOut }) {
  if (!authenticated) return { enabled: false, mode: "off", ready: true };
  if (timedOut) return { enabled: false, mode: "off", ready: true };
  if (!api) return { enabled: false, mode: "off", ready: true };
  const { enabled, mode } = parseUiV2Payload(api);
  return { enabled: enabled === true, mode, ready: true };
}

function domClassForUiV2(enabled) {
  return `app${enabled ? " ui-v2" : ""}`;
}

test("non-admin: ui-v2 enabled false → no ui-v2 class", () => {
  const state = resolveUiV2({
    authenticated: true,
    api: { enabled: false, mode: "admins" },
    timedOut: false,
  });
  assert.equal(state.enabled, false);
  assert.equal(domClassForUiV2(state.enabled), "app");
  assert.ok(!domClassForUiV2(state.enabled).includes("ui-v2"));
});

test("ui-v2 API timeout → legacy", () => {
  const state = resolveUiV2({ authenticated: true, api: null, timedOut: true });
  assert.equal(state.enabled, false);
  assert.equal(state.mode, "off");
});

test("ui-v2 explicit true only", () => {
  assert.equal(parseUiV2Payload({ enabled: true }).enabled, true);
  assert.equal(parseUiV2Payload({ enabled: "true" }).enabled, false);
  assert.equal(parseUiV2Payload({ enabled: 1 }).enabled, false);
  assert.equal(parseUiV2Payload({}).enabled, false);
});