import { saveToZotero } from './zotero.js';

const save = document.querySelector('#save');
const status = document.querySelector('#status');
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
const item = await chrome.runtime.sendMessage({ type: 'get-zotero-item', token }).catch(() => null);

if (!item) {
  status.textContent = 'This save page has expired. Reopen it from the citation dialog.';
} else {
  document.querySelector('#title').textContent = item.title;
  save.disabled = false;
  save.addEventListener('click', async (event) => {
    if (!event.isTrusted || save.disabled) {
      return;
    }
    save.disabled = true;
    status.textContent = 'If Chrome prompts you, allow localhost access to continue…';
    const messages = {
      saved: 'Saved to Zotero.',
      duplicate: 'This DOI already appears on a matching item in My Library.',
      uncertain: 'Zotero did not confirm the save. Check My Library before trying another save.',
    };
    try {
      const granted = await chrome.permissions.request({ origins: ['http://localhost/*'] });
      if (!granted) {
        status.textContent = 'Chrome did not grant localhost access. You can still import a citation file.';
        save.disabled = false;
        return;
      }
      status.textContent = 'Connecting to Zotero…';
      const result = await navigator.locks.request('zotero-save', () => saveToZotero(item, () => {
        status.textContent = 'Waiting for approval in Zotero…';
      }));
      status.textContent = messages[result];
    } catch (error) {
      status.textContent = error.message;
      save.disabled = false;
    }
  });
}
