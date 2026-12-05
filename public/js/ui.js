const PROPERTIES = new Set([
  'id', 'className', 'name', 'type', 'value', 'htmlFor', 'placeholder', 'title',
  'role', 'tabIndex', 'disabled', 'checked', 'required', 'readOnly', 'min', 'max',
  'step', 'href', 'src', 'alt', 'method', 'action', 'inputMode', 'autoComplete',
  'hidden', 'selected', 'defaultSelected',
]);

function appendChildren(node, children) {
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) {
      appendChildren(node, child);
    } else if (child instanceof Node) {
      node.append(child);
    } else {
      node.append(document.createTextNode(String(child)));
    }
  }
}

// Build a DOM node from text and elements. Do not pass markup.
export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'dataset' && typeof value === 'object') {
      for (const [dataKey, dataValue] of Object.entries(value)) {
        if (dataValue != null) node.dataset[dataKey] = String(dataValue);
      }
    } else if (key === 'text') {
      node.textContent = String(value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key.startsWith('aria-') || key === 'for') {
      node.setAttribute(key, value === true ? '' : String(value));
    } else if (PROPERTIES.has(key)) {
      node[key] = value;
    } else {
      node.setAttribute(key, value === true ? '' : String(value));
    }
  }
  appendChildren(node, children);
  return node;
}
