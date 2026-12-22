// Three kinds of device, three weights of graphics. The desktop gets everything; a phone browser gets lighter
// grass, a lower resolution cap and plain shadows; the Android app is the lightest of all, since it runs on
// the widest range of phones: lower resolution again, small shadow maps updated less often, simpler
// characters sooner, and no idle toy animations unless the player picks High.
export const PROFILES = {
  desktop: { cap: { low: 1.25, medium: 2, high: 2.5 }, shadow: { low: 0, medium: 1024, high: 2048 }, softShadow: true, shadowEvery: { low: 2, medium: 2, high: 1 }, detail: 1, grass: 'full', toys: { low: false, medium: true, high: true } },
  phone: { cap: { low: 1, medium: 1.5, high: 2 }, shadow: { low: 0, medium: 1024, high: 1024 }, softShadow: false, shadowEvery: { low: 2, medium: 2, high: 2 }, detail: 0.8, shadowMin: 0.9, grass: 'lite', toys: { low: false, medium: true, high: true } },
  apk: { cap: { low: 1, medium: 1.35, high: 1.75 }, shadow: { low: 0, medium: 512, high: 1024 }, softShadow: false, shadowEvery: { low: 3, medium: 3, high: 2 }, detail: 0.6, shadowMin: 1.2, grass: 'lite', toys: { low: false, medium: false, high: true } },
};
export const DEVICE = { kind: 'desktop', get p() { return PROFILES[this.kind]; } };
