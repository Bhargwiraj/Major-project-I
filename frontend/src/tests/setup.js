import '@testing-library/jest-dom/vitest'

// Clean browser mocks for jsdom tests
if (!globalThis.fetch) {
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ status: 'ok', mediapipe_ready: true, active_rooms: 0 }),
  })
}

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {}
}
