"use server";

import { requireUser } from "@/lib/session";
import { answerPolicyQuestion } from "@/lib/services/assistant";

export type AskState = { answer?: string; source?: string; error?: string } | undefined;

export async function askPolicyQuestion(
  _prev: AskState,
  formData: FormData
): Promise<AskState> {
  const user = await requireUser();
  const question = String(formData.get("question") ?? "").trim();
  if (!question) return { error: "Ask a question first." };

  try {
    const result = await answerPolicyQuestion(user.orgId, question);
    return { answer: result.answer, source: result.source };
  } catch {
    return { error: "Could not answer right now." };
  }
}