// FIXTURE: Babel parses this but @babel/traverse can throw while building
// scope bindings because the imported and local declarations collide.
import { selfRef } from "./self.js";

export function selfRef(): number {
  return selfRef();
}
