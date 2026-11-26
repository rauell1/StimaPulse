import { z } from "zod";

const textPartSchema = z.object({
  type: z.literal("text"),
  text: z.string().max(8000),
  state: z.enum(["streaming", "done"]).optional(),
});

const stepStartPartSchema = z.object({
  type: z.literal("step-start"),
});

// Tool UI parts returned by AI SDK v7 (e.g. `tool-calculateSolarBessSystem`)
// are echoed back in assistant history on subsequent turns by `useChat`.
const toolUiPartSchema = z.object({
  type: z.string().regex(/^(?:tool-[A-Za-z0-9_-]{1,80}|dynamic-tool)$/),
  toolCallId: z.string().min(1).max(200),
  toolName: z.string().min(1).max(80).optional(),
  state: z.enum([
    "input-streaming",
    "input-available",
    "output-available",
    "output-error",
  ]),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
  errorText: z.string().max(2000).optional(),
}).passthrough();

const userMessageSchema = z.object({
  id: z.string().max(200).optional(),
  role: z.literal("user"),
  parts: z.array(z.union([textPartSchema, stepStartPartSchema])).max(8).optional(),
  content: z.string().max(8000).optional(),
}).refine(
  (message) => Boolean(message.parts?.some((part) => part.type === "text" && part.text) || message.content),
  "Message text is required",
);

const assistantMessageSchema = z.object({
  id: z.string().max(200).optional(),
  role: z.literal("assistant"),
  parts: z.array(z.union([textPartSchema, stepStartPartSchema, toolUiPartSchema])).max(24).optional(),
  content: z.string().max(8000).optional(),
}).refine(
  (message) =>
    Boolean(
      message.parts?.some(
        (part) =>
          (part.type === "text" && typeof part.text === "string" && part.text.length > 0) ||
          part.type.startsWith("tool-") ||
          part.type === "dynamic-tool",
      ) ||
      message.content,
    ),
  "Message text is required",
);

export const assistantMessagesSchema = z.array(z.discriminatedUnion("role", [userMessageSchema, assistantMessageSchema]))
  .min(1)
  .max(50)
  .refine(
    (messages) =>
      messages.reduce(
        (total, message) =>
          total +
          (message.content?.length ?? 0) +
          (message.parts?.reduce(
            (size, part) => size + (part.type === "text" && typeof part.text === "string" ? part.text.length : 0),
            0,
          ) ?? 0),
        0,
      ) <= 32000,
    "Conversation exceeds the input budget",
  );
