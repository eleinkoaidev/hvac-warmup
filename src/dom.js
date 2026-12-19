export const $ = (id) => document.getElementById(id);
export const all = (selector) => [...document.querySelectorAll(selector)];

// Builds an element. Text is always set as plain text, never as HTML.
export function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export function show(id) {
  for (const section of all('[data-screen]')) section.hidden = section.id !== id;
  window.scrollTo(0, 0);
  document.dispatchEvent(new CustomEvent('screen', { detail: id }));
}
