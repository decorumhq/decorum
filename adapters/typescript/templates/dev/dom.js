/** Finds an element on the page. */
export const $ = (selector, within = document) => within.querySelector(selector);

/** Creates an element. Strings are added as text and never as HTML, because users and models have written some of them. */
export function el(tag, { class: name, on = {}, ...properties } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), properties);
  if (name) element.className = name;
  for (const [event, listener] of Object.entries(on)) element.addEventListener(event, listener);
  element.append(...children.filter((child) => child !== undefined && child !== null && child !== false));
  return element;
}

export const seconds = (ms) => (ms < 50 ? "< 0.1 s" : `${(ms / 1000).toFixed(1)} s`);
