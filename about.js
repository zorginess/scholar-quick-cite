import { projectUrl } from './project-links.js';

for (const kind of ['source', 'store']) {
  const button = document.getElementById(kind);
  const target = projectUrl(kind);
  button.hidden = !target;
  button.addEventListener('click', (event) => {
    if (event.isTrusted && target) {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  });
}
