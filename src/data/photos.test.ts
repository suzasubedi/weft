import { describe, expect, it } from "vitest";
import { MATERIALS } from "./materials";
import { ALL_PHOTOS, FIBRE_PHOTOS, photoUrl } from "./photos";

describe("photos", () => {
  it("has a photo for every fibre", () => {
    for (const m of MATERIALS) expect(FIBRE_PHOTOS[m.id], m.id).toBeDefined();
  });
  it("has no photo for a fibre that doesn't exist", () => {
    const ids = new Set(MATERIALS.map((m) => m.id));
    for (const id of Object.keys(FIBRE_PHOTOS)) expect(ids.has(id), id).toBe(true);
  });
  it("builds Unsplash CDN URLs", () => {
    expect(photoUrl(ALL_PHOTOS[0], 400, 500)).toMatch(/^https:\/\/images\.unsplash\.com\/photo-[\d]+-[0-9a-f]+\?w=400&h=500&fit=crop/);
    for (const p of ALL_PHOTOS) expect(p.alt.length).toBeGreaterThan(5);
  });
});
