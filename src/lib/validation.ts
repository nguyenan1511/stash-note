import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Username must be at least 3 characters")
  .max(32, "Username must be at most 32 characters")
  .regex(/^[a-z0-9._-]+$/, "Use only letters, numbers, dot, dash or underscore");

export const emailSchema = z.string().trim().toLowerCase().email("Invalid email").max(254);

export const ITEM_TYPES = ["link", "text", "image", "code"] as const;
// "default": no colour — the icon stays black / white like the rest of the app
export const PROJECT_COLORS = ["default", "indigo", "violet", "pink", "rose", "orange", "amber", "emerald", "teal", "sky", "slate"] as const;

export const projectInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(500).optional(),
  // a built-in icon key (or legacy emoji), or an uploaded logo: "img:<file id>"
  icon: z.string().max(40).refine((v) => !v.startsWith("img:") || /^img:[a-z0-9]{20,36}$/.test(v), "Invalid logo").optional(),
  color: z.enum(PROJECT_COLORS).optional(),
  pinned: z.boolean().optional(),
});

export const itemInput = z.object({
  type: z.enum(ITEM_TYPES),
  section: z.string().trim().max(60).optional(),
  label: z.string().trim().max(120).optional(),
  content: z.string().max(50_000),
  pinned: z.boolean().optional(),
  position: z.number().optional(),
});

export const vaultInput = z.object({
  data: z.string().min(10).max(100_000).regex(/^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/, "Must be ciphertext"),
  projectId: z.string().nullable().optional(),
});
