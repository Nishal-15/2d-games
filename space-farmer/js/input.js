/**
 * input.js — keyboard bindings. Maps key codes to one-shot actions
 * (fires once per press, ignores auto-repeat while held).
 */
const actions = new Map(); // KeyboardEvent.code -> handler

/** Bind every code in `codes` to `handler`. */
export function bindKeys(codes, handler) {
  for (const code of codes) actions.set(code, handler);
}

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const handler = actions.get(event.code);
  if (!handler) return;
  event.preventDefault();
  handler();
});
