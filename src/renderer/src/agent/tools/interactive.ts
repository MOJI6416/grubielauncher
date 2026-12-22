import { waitForUser } from "../pending";
import { nextId } from "../store";
import { AgentTool, PlanStep, PlanStepStatus } from "../types";

const MAX_OPTIONS = 6;
const MAX_PLAN_STEPS = 12;

const NO_RUN = { ok: false, error: "There is no conversation to show it in" };

const PLAN_STATUSES: PlanStepStatus[] = ["pending", "active", "done"];

function normalizeOptions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item !== "")
    .slice(0, MAX_OPTIONS);
}

function normalizeSteps(value: unknown): PlanStep[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter(
      (step) => step && typeof step.title === "string" && step.title !== "",
    )
    .slice(0, MAX_PLAN_STEPS)
    .map((step) => ({
      title: String(step.title),
      status: PLAN_STATUSES.includes(step.status) ? step.status : "pending",
    }));
}

export const askUser: AgentTool = {
  name: "ask_user",
  risk: "read",
  description:
    'Ask the user a clarifying question and wait for their answer. Call this BEFORE any other tool when the request does not say which instance, which mod or which Minecraft version it means — for example "install a mod for me" or "fix my build". Do not resolve the ambiguity yourself by listing instances and picking one. The one exception is a question about a crash when exactly one entry under "Recent game sessions" in the system prompt crashed: that instance is the one meant, so read its log instead of asking. Never ask for the Minecraft version or loader of an instance the user already named — they are in the instance list. Offer concrete options when you can; the user can also type a free answer.',
  parameters: {
    type: "object",
    properties: {
      question: { type: "string" },
      options: {
        type: "array",
        items: { type: "string" },
        description: "Up to 6 concrete choices shown as buttons",
      },
      multiSelect: {
        type: "boolean",
        description: "Allow picking several options at once",
      },
    },
    required: ["question"],
  },
  summarize: () => ({ key: "agent.tools.askUser" }),
  run: async (input, run) => {
    if (!run) return NO_RUN;
    const question = String(input?.question ?? "").trim();
    if (question === "") return { ok: false, error: "question is required" };

    const id = nextId("question");

    run.pushTimeline({
      kind: "question",
      id,
      question,
      options: normalizeOptions(input?.options),
      multiSelect: input?.multiSelect === true,
      answer: null,
    });

    const answer = await waitForUser(id, run.chatId);

    if (answer === null) {
      run.patchTimelineItem(id, (item) =>
        item.kind === "question" ? { ...item, answer: "" } : item,
      );
      return {
        ok: false,
        error: "The user did not answer and stopped the run",
      };
    }

    run.patchTimelineItem(id, (item) =>
      item.kind === "question" ? { ...item, answer } : item,
    );

    return { ok: true, data: { answer } };
  },
};

export const updatePlan: AgentTool = {
  name: "update_plan",
  risk: "read",
  description:
    "Show or update a checklist of the steps you are going to take, so the user can follow along. Use it only for a task that needs five or more tool calls. Call it at most twice — at the start and when the work is done — and always together with another tool call in the same turn. Keep the same step titles between calls.",
  parameters: {
    type: "object",
    properties: {
      steps: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            status: { type: "string", enum: PLAN_STATUSES },
          },
          required: ["title", "status"],
        },
      },
    },
    required: ["steps"],
  },
  summarize: () => ({ key: "agent.tools.updatePlan" }),
  run: async (input, run) => {
    if (!run) return NO_RUN;
    const steps = normalizeSteps(input?.steps);
    if (steps.length === 0) return { ok: false, error: "steps is required" };

    const existingId = run.read().planItemId;

    if (existingId) {
      run.patchTimelineItem(existingId, (item) =>
        item.kind === "plan" ? { ...item, steps } : item,
      );
    } else {
      const id = nextId("plan");
      run.pushTimeline({ kind: "plan", id, steps });
      run.update((state) => ({ ...state, planItemId: id }));
    }

    return { ok: true, data: { steps: steps.length } };
  },
};
