import { resetDemo } from './api.js';

export function mountShell() {
  const button = document.querySelector('#reset-demo');
  if (!button) return;
  button.addEventListener('click', () => {
    button.disabled = true;
    resetDemo();
    window.location.assign('/');
  });
}
