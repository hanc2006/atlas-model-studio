import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { civitaiStatus, onlineDetail, searchOnline } from "./online-search.server";

const cursor = z.string().max(2000).nullable();
const searchInput = z.object({
  q: z.string().max(120),
  modelId: z.string().max(40).nullable(),
  type: z.string().max(40),
  site: z.string().max(40),
  sort: z.string().max(40),
  hfCursor: cursor,
  civitaiCursor: cursor,
  first: z.boolean(),
});
/** Public: reads only the public Hugging Face and Civitai search APIs. */
export const searchOnlineAssets = createServerFn({ method: "GET" })
  .inputValidator((d) => searchInput.parse(d))
  .handler(async ({ data }) => {
    const gatewayKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["UDC_CIVITAI_API_KEY"];
    const auth = gatewayKey && connectionKey ? { gatewayKey, connectionKey } : null;
    const { first, ...query } = data;
    return searchOnline(query, first, auth);
  });

const detailInput = z.object({
  site: z.enum(["huggingface", "civitai"]),
  id: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[\w.\-/]+$/),
});
export const getOnlineAsset = createServerFn({ method: "GET" })
  .inputValidator((d) => detailInput.parse(d))
  .handler(async ({ data }) => {
    if (data.site === "civitai" && !/^\d+$/.test(data.id)) return null;
    if (data.site === "huggingface" && !/^[\w.-]+\/[\w.-]+$/.test(data.id)) return null;
    const gatewayKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["UDC_CIVITAI_API_KEY"];
    const auth = gatewayKey && connectionKey ? { gatewayKey, connectionKey } : null;
    return onlineDetail(data.site, data.id, auth);
  });

/** Reports connection state only; tokens and connection keys never cross the RPC boundary. */
export const getCivitaiAuthStatus = createServerFn({ method: "GET" }).handler(async () => {
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["UDC_CIVITAI_API_KEY"];
  const auth = gatewayKey && connectionKey ? { gatewayKey, connectionKey } : null;
  return civitaiStatus(auth);
});
