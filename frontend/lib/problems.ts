// What people see when something fails: a short title, a plain sentence, and whether "Try again" can help.
// Kept free of imports so it can be unit tested and used on the server and in the browser alike.

export type ProblemKind = "offline" | "slow" | "busy" | "unavailable" | "error";

export type Problem = {
  kind: ProblemKind;
  title: string;
  message: string;
  /** True when trying again might work; false when nothing the visitor does will change it (e.g. data not loaded yet). */
  retry: boolean;
};

/** `status` is the HTTP status of the failed request, or 0 when the server could not be reached at all. */
export function problemForStatus(status: number, subject: string, development = false): Problem {
  if (status === 0) {
    return { kind: "offline", title: "Can't reach Siamsil", message: "Check your internet connection, then try again.", retry: true };
  }
  if (status === 408 || status === 504) {
    return { kind: "slow", title: "Siamsil is taking too long", message: "The server didn't answer in time. Please try again.", retry: true };
  }
  if (status === 429) {
    return { kind: "busy", title: "Too many requests", message: "You've searched a lot in a short time. Please wait a minute, then try again.", retry: true };
  }
  if (status === 503) {
    const hint = development ? " Build it with python3 ml_pipeline/scripts/build_language_db.py." : "";
    return { kind: "unavailable", title: `${subject} isn't available yet`, message: `${subject} data isn't loaded on this server yet.${hint}`, retry: false };
  }
  return { kind: "error", title: "Something went wrong", message: "The problem is on our side, not yours. Please try again.", retry: true };
}

/** One line for places that only have room for text (and for screen-reader summaries). */
export function problemText(problem: Problem): string {
  return `${problem.title}. ${problem.message}`;
}
