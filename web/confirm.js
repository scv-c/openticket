/* 사람의 확인이 필요한 쓰기(규격 Ⅵ-1 · Ⅴ-5 의 needs_confirm). 상세의 날짜 고치기가 씀.
   send(confirm) 를 한 번 보내 409 needs_confirm 이 오면 경고 팝업을 띄우고,
   계속을 누르면 confirm: [kinds…] 를 붙여 다시 보냄. 그만두면 null */
import { escapeHtml } from './ui.js';
import { shortDate, ownEntry } from './model.js';
import { t } from './i18n.js';

/* 바뀌는 날짜 칸의 이름(서버가 주는 start · due). 모르는 칸은 칸 이름 그대로 */
const FIELD = { start: 'confirm.field.start', due: 'confirm.field.due' };
const fieldName = field => { const key = ownEntry(FIELD, field); return key ? t(key) : field; };
const day = date => escapeHtml(shortDate(date));

/**
 * 보내 보고, 서버가 확인을 물으면(needs_confirm: 날짜가 상위 · 하위로 번짐) 경고 팝업을 띄워 고른 대로 다시 보냄.
 * @param {(confirm?: string[]) => Promise<any>} send 보내기. 처음에는 인자 없이, 다시 보낼 때는 서버가 물은 종류(kinds)를 넘김
 * @param {object} [options]
 * @param {string[]} [options.ancestors=[]] 고친 티켓의 위로 가는 길(path). 바뀌는 티켓을 상위와 하위로 가름
 * @param {(id: string) => string} [options.titleOf] 번호 → 제목(팝업의 목록에 씀). 기본은 빈 글
 * @returns {Promise<any|null>} send 의 답. 사람이 그만두면 null. needs_confirm 이 아닌 오류는 그대로 던짐
 */
export async function sendWithConfirm(send, { ancestors = [], titleOf = () => '' } = {}) {
  try {
    return await send();
  } catch (error) {
    if (error.code !== 'needs_confirm') throw error;
    const kinds = error.details?.kinds ?? [];
    const yes = await askConfirm({ kinds, changes: error.details?.changes ?? [], ancestors, titleOf, message: error.message });
    return yes ? send(kinds) : null;
  }
}

/**
 * 경고 팝업: 상위가 따라 바뀌면(cascadeDates) "계속 · 그만둠", 하위가 밖으로 나가면(shrinkOutside) "하위도 맞춤 · 그만둠".
 * @param {object} p kinds · changes · message 는 서버 오류(needs_confirm)의 것, ancestors · titleOf 는 sendWithConfirm 과 같음
 * @returns {Promise<boolean>} 계속하면 true, 그만두면 false
 */
export function askConfirm({ kinds, changes, ancestors, titleOf, message }) {
  const uppers = changes.filter(change => ancestors.includes(change.id));
  const lowers = changes.filter(change => !ancestors.includes(change.id));
  const count = list => new Set(list.map(change => change.id)).size;
  const fields = list => [...new Set(list.map(change => fieldName(change.field)))].join(t('word.sep'));
  const lines = list => `<ul class="confirm-list">${list.map(change => `
      <li><span class="confirm-id">${escapeHtml(change.id)}</span><span class="confirm-title">${escapeHtml(titleOf(change.id))}</span>
        <span class="confirm-dates">${escapeHtml(fieldName(change.field))} ${day(change.from)} → <b>${day(change.to)}</b></span></li>`).join('')}</ul>`;

  let head = message || t('confirm.head');
  let body = '';
  let yesLabel = t('confirm.yes');
  if (kinds.includes('shrinkOutside')) {
    head = t('confirm.shrink.head', { n: count(lowers) });
    body = `<p class="confirm-note">${escapeHtml(t('confirm.shrink.note'))}</p>${lines(lowers)}`;
    if (uppers.length) body += `<p class="confirm-note">${escapeHtml(t('confirm.shrink.uppers', { n: count(uppers) }))}</p>${lines(uppers)}`;
    yesLabel = t('confirm.shrink.yes');
  } else if (kinds.includes('cascadeDates')) {
    head = t('confirm.cascade.head', { n: count(uppers), fields: fields(uppers) });
    body = lines(uppers);
    if (lowers.length) body += `<p class="confirm-note">${escapeHtml(t('confirm.cascade.lowers', { n: count(lowers) }))}</p>${lines(lowers)}`;
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'confirm';
  dialog.setAttribute('aria-labelledby', 'confirm-head');
  dialog.innerHTML = `
    <h2 class="confirm-head" id="confirm-head">${escapeHtml(head)}</h2>
    ${body}
    <div class="confirm-actions">
      <button class="confirm-btn" type="button" value="no">${escapeHtml(t('confirm.no'))}</button>
      <button class="confirm-btn is-primary" type="button" value="yes" autofocus>${escapeHtml(yesLabel)}</button>
    </div>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('click', event => {
      const button = event.target.closest('.confirm-btn');
      if (button) dialog.close(button.value);
      else if (event.target === dialog) dialog.close('no');
    });
    // Esc 로 닫으면 returnValue 가 비어 그만둠으로 침
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    }, { once: true });
  });
}
