import { describe, expect, it } from "vitest";
import { handleProductRequest, isPrivateAddress } from "./readProduct";

describe("isPrivateAddress", () => {
  it("blocks internal and metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe("handleProductRequest", () => {
  it("asks for a link when none is given", async () => {
    expect((await handleProductRequest(null)).status).toBe(400);
  });

  it("rejects non-web links and internal hosts before fetching anything", async () => {
    expect((await handleProductRequest("file:///etc/passwd")).status).toBe(400);
    expect((await handleProductRequest("http://127.0.0.1/admin")).status).toBe(400);
    expect((await handleProductRequest("http://169.254.169.254/latest/meta-data")).status).toBe(400);
    expect((await handleProductRequest("https://user:pass@example.com/")).status).toBe(400);
    expect((await handleProductRequest("not a link")).status).toBe(400);
  });
});
