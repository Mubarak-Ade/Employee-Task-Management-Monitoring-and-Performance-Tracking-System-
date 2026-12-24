import { resetApiHttpForTests } from "./http";
import { resetSessionForTests } from "./session";

export function resetApiClientForTests(): void {
  resetSessionForTests();
  resetApiHttpForTests();
}
