/** Practice choices may represent a pair when the question asks for two answers. */
export function isCorrectChoice(choice: string, answers: readonly string[], practiceAnswers?: readonly string[]): boolean {
  return (practiceAnswers ?? answers).some((answer) => answer.toLocaleLowerCase() === choice.toLocaleLowerCase());
}
