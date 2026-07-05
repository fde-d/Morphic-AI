import type { InterviewSession, QuestionStep } from "./types.js";

export class AgentBudgetExceeded extends Error {
  constructor(message = "Interview agent budget exceeded.") {
    super(message);
    this.name = "AgentBudgetExceeded";
  }
}

export class AgentUnavailable extends Error {
  constructor(message = "Interview agent unavailable.") {
    super(message);
    this.name = "AgentUnavailable";
  }
}

export interface AgentFollowUp {
  stepId: string;
  prompt: string;
  turnsUsed: number;
  mode: InterviewSession["mode"];
}

export interface InterviewAgent {
  followUp(step: QuestionStep, answer: string, session: InterviewSession): Promise<AgentFollowUp | null>;
}

export class MockInterviewAgent implements InterviewAgent {
  constructor(private readonly maxTurns = 15) {}

  // eslint-disable-next-line @typescript-eslint/require-await
  async followUp(step: QuestionStep, answer: string, session: InterviewSession): Promise<AgentFollowUp | null> {
    if (session.mode === "skeleton" || !step.followUpPrompt || !answer.trim()) return null;
    const turnsUsed = session.answers.filter((a) => !a.skipped).length + 1;
    if (turnsUsed > this.maxTurns) throw new AgentBudgetExceeded();
    return {
      stepId: step.id,
      prompt: `${step.followUpPrompt} (${answer.trim().slice(0, 80)})`,
      turnsUsed,
      mode: "agent",
    };
  }
}

export async function safeFollowUp(
  agent: InterviewAgent,
  step: QuestionStep,
  answer: string,
  session: InterviewSession,
): Promise<AgentFollowUp | null> {
  try {
    return await agent.followUp(step, answer, session);
  } catch (err) {
    if (err instanceof AgentBudgetExceeded || err instanceof AgentUnavailable) return null;
    throw err;
  }
}
