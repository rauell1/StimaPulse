import { z } from "zod";
export const assistantMessagesSchema = z.array(z.object({
  id: z.string().max(200).optional(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.union([z.object({ type: z.literal("text"), text: z.string().max(8000), state: z.enum(["streaming", "done"]).optional() }), z.object({ type: z.literal("step-start") })])).max(8).optional(),
  content: z.string().max(8000).optional(),
}).refine(message => Boolean(message.parts?.some(part => part.type === "text" && part.text) || message.content), "Message text is required"))
  .min(1).max(50).refine(messages => messages.reduce((total, message) => total + (message.content?.length ?? 0) +
    (message.parts?.reduce((size, part) => size + (part.type === "text" ? part.text.length : 0), 0) ?? 0), 0) <= 32000,
    "Conversation exceeds the input budget");
