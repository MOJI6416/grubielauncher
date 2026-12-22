import { shell } from "electron";
import { journal } from "../journal/journal";

const LINUX_ANSWER_MS = 2000;

export async function openPath(target: string): Promise<string> {
  const opening = shell.openPath(target);
  if (process.platform !== "linux") return opening;

  let timer: NodeJS.Timeout | undefined;
  const stillOpen = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), LINUX_ANSWER_MS);
  });
  const answer = await Promise.race([opening, stillOpen]);
  clearTimeout(timer);
  if (answer !== null) return answer;

  void opening.then(
    (failure) => {
      if (failure) journal.warn("app", "path not opened", { failure });
    },
    (error) => journal.failure("app", "path not opened", error),
  );
  return "";
}
