import { z } from "zod";

export const QuestionChoice = z.object({
  value: z.string().min(1),
  label: z.string().min(1),
});
export type QuestionChoice = z.infer<typeof QuestionChoice>;

export const QuestionStep = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  prompt: z.string().min(1),
  kind: z.enum(["text", "choice", "multi-choice"]),
  required: z.boolean().default(true),
  choices: z.array(QuestionChoice).default([]),
  helper: z.string().optional(),
  followUpPrompt: z.string().optional(),
});
export type QuestionStep = z.infer<typeof QuestionStep>;

export const QuestionTree = z.object({
  vendorId: z.string().min(1),
  treeVersion: z.string().min(1),
  title: z.string().min(1),
  steps: z.array(QuestionStep).min(1),
});
export type QuestionTree = z.infer<typeof QuestionTree>;

export const InterviewAnswer = z.object({
  stepId: z.string().min(1),
  value: z.union([z.string(), z.array(z.string())]),
  raw: z.string().min(1),
  skipped: z.boolean().default(false),
  updatedAt: z.string().datetime(),
});
export type InterviewAnswer = z.infer<typeof InterviewAnswer>;

export const InterviewMode = z.enum(["skeleton", "agent"]);
export type InterviewMode = z.infer<typeof InterviewMode>;

export const InterviewSession = z.object({
  sessionId: z.string().min(1),
  vendorId: z.string().min(1),
  treeVersion: z.string().min(1),
  mode: InterviewMode.default("skeleton"),
  answers: z.array(InterviewAnswer).default([]),
});
export type InterviewSession = z.infer<typeof InterviewSession>;
