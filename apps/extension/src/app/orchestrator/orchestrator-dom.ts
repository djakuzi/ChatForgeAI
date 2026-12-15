export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(label: string, action: () => unknown, disabled = false) {
  const node = element('button', label, 'button button-secondary');
  node.type = 'button';
  node.disabled = disabled;
  node.addEventListener('click', action);
  return node;
}

export function selectOption(value: string | number, label: string) {
  const option = element('option', label);
  option.value = String(value);
  return option;
}
