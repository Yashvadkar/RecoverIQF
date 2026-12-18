import { z } from "zod";

export const reassignSchema = z.object({
  agentId: z.string().uuid("Select an agent."),
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters.")
    .max(500, "Reason cannot exceed 500 characters."),
});

export const resolveDisputeSchema = z.object({
  outcome: z.enum(["resolved", "rejected"]),
  note: z
    .string()
    .trim()
    .min(3, "Resolution note is required.")
    .max(1000, "Note cannot exceed 1000 characters."),
});

export const reviewWeightProposalSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z
    .string()
    .trim()
    .min(3, "Review note is required.")
    .max(1000, "Note cannot exceed 1000 characters."),
});
