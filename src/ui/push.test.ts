import { describe, expect, it } from "vitest";
import { urlBase64ToUint8Array } from "./push.js";

describe("urlBase64ToUint8Array", () => {
  it("decodes plain base64", () => {
    // "hi!" = aGkh
    expect([...urlBase64ToUint8Array("aGkh")]).toEqual([0x68, 0x69, 0x21]);
  });

  it("handles URL-safe alphabet and missing padding", () => {
    // 0xfb 0xff 0xbf encodes to "+/+/" in standard base64, "-_-_" URL-safe.
    expect([...urlBase64ToUint8Array("-_-_")]).toEqual([0xfb, 0xff, 0xbf]);
    // Unpadded input (VAPID keys come unpadded): "TWE" = "Ma"
    expect([...urlBase64ToUint8Array("TWE")]).toEqual([0x4d, 0x61]);
  });
});
