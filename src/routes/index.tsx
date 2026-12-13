import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Atlas } from "@/components/atlas/atlas";
export const Route = createFileRoute("/")({
  validateSearch: z.object({
    model: z.string().optional(),
    media: z.string().optional(),
    category: z.string().optional(),
    status: z.string().optional(),
    q: z.string().optional(),
    tab: z.string().optional(),
    oq: z.string().optional(),
    otype: z.string().optional(),
    site: z.string().optional(),
    sort: z.string().optional(),
    base: z.string().optional(),
    result: z.string().optional(),
  }),
  head: () => ({
    meta: [
      { title: "Model Atlas — Your remote creative workspace" },
      {
        name: "description",
        content: "Manage your ComfyUI servers, models, and creative workflows in one workspace.",
      },
      { property: "og:title", content: "Model Atlas" },
      { property: "og:description", content: "Your remote creative workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Atlas,
});
