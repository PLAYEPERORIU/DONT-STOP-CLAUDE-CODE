import { z } from "zod";
export const categories = [
  "feature",
  "quality",
  "accessibility",
  "performance",
  "tests",
  "documentation",
];
export const states = ["inbox", "approved", "review", "done", "dismissed"];
export const id = z.string().regex(/^[a-f0-9]{12}$/);
const text = (max) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (value) => !/[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(value),
      "Unsupported control character",
    );
const title = text(120).refine((s) => !s.includes("\n"));
export const idea = z.strictObject({
  title,
  category: z.enum(categories),
  priority: z.enum(["low", "normal", "high"]),
  summary: text(600),
  prompt: text(4000),
  criteria: z.array(text(300)).min(1).max(6),
  checks: z.array(text(300)).min(1).max(5),
});
export const task = idea.extend({
  id,
  status: z.enum(states),
  created: z.iso.datetime(),
  updated: z.iso.datetime(),
  origin: z.enum(["manual", "nemotron"]),
  events: z.array(z.object({ at: z.iso.datetime(), message: text(300) })),
});
export const snapshot = z
  .strictObject({ version: z.literal(1), tasks: z.array(task).max(1000) })
  .refine(
    (s) => new Set(s.tasks.map((t) => t.id)).size === s.tasks.length,
    "Duplicate task ID",
  );
export const edits = z.strictObject({
  summary: text(600),
  changes: z
    .array(
      z.strictObject({
        path: text(300),
        before: z.string().min(1).max(12000),
        after: z.string().max(20000),
      }),
    )
    .min(1)
    .max(12),
});
export function formatPrompt(item) {
  return [
    item.title,
    item.summary,
    item.prompt,
    "Acceptance criteria",
    ...item.criteria.map((v) => `- ${v}`),
    "Verification",
    ...item.checks.map((v) => `- ${v}`),
  ].join("\n\n");
}
export function parseBoard(input) {
  const result = snapshot.safeParse(JSON.parse(input));
  if (!result.success)
    throw Error("Invalid board. Export a version 1 board with dscc export.");
  return result.data;
}
