import { describe, expect, it } from "vitest";
import { civitaiRequest, civitaiStatus } from "@/lib/online-search.server";

describe("shared Civitai authentication", () => {
  it("keeps anonymous requests on the public Civitai API", () => {
    const request = civitaiRequest("/models?limit=12", null);
    expect(request.url).toBe("https://civitai.com/api/v1/models?limit=12");
    expect(request.headers).not.toHaveProperty("Authorization");
    expect(request.headers).not.toHaveProperty("X-Connection-Api-Key");
  });

  it("routes connected searches through the server-side connector without a browser token", () => {
    const request = civitaiRequest("/models?limit=12", {
      gatewayKey: "test-gateway-key",
      connectionKey: "test-connection-key",
    });
    expect(request.url).toBe(
      "https://connector-gateway.lovable.dev/udc_civitai/models?limit=12",
    );
    expect(request.headers).toMatchObject({
      Authorization: "Bearer test-gateway-key",
      "X-Connection-Api-Key": "test-connection-key",
    });
  });

  it("reports a missing shared token without making a request", async () => {
    await expect(civitaiStatus(null)).resolves.toEqual({
      configured: false,
      connected: false,
      username: "",
      error: "No shared token is connected.",
    });
  });
});
