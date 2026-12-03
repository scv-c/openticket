/* 맨 위 막대(네 화면과 보드 설정 쪽 같음): 이름(마크와 Open ticket) · 보기 바꾸기 · 보고 있는 카드 · 내 차례 · 안 읽은 댓글 · 새로 끝난 일 · 점검 문제(뒤의 둘은 있을 때만)
   · AI 연결 칩(누르면 연결 창, connect.js) · 보드 설정 단추(톱니, 설정 쪽에서는 눌린 모양) · 도움말 단추(사용법 다시 보기).
   막대 밖의 네 화면 공통도 여기서: 막대 바로 아래 시연 보드 띠, 꼬리말의 자료 자리 한 줄, [복사] 단추.
   실시간 줄(SSE)도 여기서 받음: 가리키기 · 듣는 세션은 보드 한 판에 바로 넣고 막대를 다시 그리며, 화면에는 훅으로 알림.
   설정이 바뀌면(config) 보드를 다시 읽음: 칸 · 확인 방식 · 참여자는 보드 답에 있어 화면마다 그것으로 다시 그림.
   mountTopbar(page) 의 page(화면이 넘기는 것):
   - board() 보드 한 판, unread() 안 읽은 댓글 수, reload() 다시 읽기(묶어서 부름)
   - onViewing(id) '보고 있는 카드' 칩을 누르면, onUnread() '안 읽은 댓글' 칩을 누르면
   - onEvent(event) · onPointer() · onListeners() 실시간 줄의 이벤트 · 가리키기 · 듣는 대화가 오면(셋 다 없어도 됨)
   - onLive(live) 실시간 줄이 붙거나 끊기면(없어도 됨)
   - onHelp() 도움말 단추를 누르면(보드만. 없으면 보드로 가서 화면 안내를 띄움)
   돌려주는 것: render() 막대를 다시 그림 */
import * as api from './api.js';
import { personOf, countOf, listenChip, placeOf } from './model.js';
import { escapeHtml, showError, copyOnClick, ICON, safely } from './ui.js';
import { mountTurns } from './turn.js';
import { mountReports } from './report.js';
import { mountCheck } from './check.js';
import { mountConnect } from './connect.js';

const VIEWS = [['index.html', '보드'], ['gantt.html', '일정'], ['people.html', '담당별']];
const SETTINGS = ['settings.html', '보드 설정'];
const BAND = '티켓 · 댓글 · 역할 모두 보여 드리려고 지어낸 예시예요. 내 프로젝트의 보드는 나와 AI 둘로 시작하고, 역할은 직접 이름 지어 더해요. '
  + "시작하는 법은 설명서의 '바로 해 보기'에 있어요.";

export function mountTopbar(page) {
  const bar = document.getElementById('topbar');
  const here = location.pathname.split('/').pop() || 'index.html';
  bar.innerHTML = `
    <h1 class="brand"><span class="brand-mark" aria-hidden="true"></span>Open ticket</h1>
    <nav class="views" aria-label="보기">${VIEWS.map(([file, name]) => (file === here
      ? `<a class="is-on" href="${api.withSession(file)}" aria-current="page">${name}</a>`
      : `<a href="${api.withSession(file)}">${name}</a>`)).join('')}</nav>
    <div class="status">
      <button class="chip" id="viewing" type="button" disabled>보고 있는 카드 없음</button>
      <button class="chip" id="turn" type="button">내 차례 없음</button>
      <button class="chip" id="unread" type="button" disabled>안 읽은 댓글 없음</button>
      <button class="chip" id="reports" type="button" hidden></button>
      <button class="chip is-pending" id="check" type="button" hidden></button>
    </div>
    <div class="top-end">
      <button class="chip listening is-off" id="listening" type="button">
        <span class="listen-dot"></span><span class="listening-text" aria-live="polite">서버에 잇는 중</span>
      </button>
      <a class="help-btn settings-btn" href="${api.withSession(SETTINGS[0])}" aria-label="${SETTINGS[1]}" title="${SETTINGS[1]}"${here === SETTINGS[0] ? ' aria-current="page"' : ''}>${ICON.gear}</a>
      <button class="help-btn" id="help" type="button" aria-label="사용법 다시 보기" title="사용법 다시 보기">?</button>
    </div>`;
  const viewing = bar.querySelector('#viewing');
  const turnChip = bar.querySelector('#turn');
  const unreadChip = bar.querySelector('#unread');
  const listening = bar.querySelector('#listening');
  const person = id => personOf(id, page.board()?.people);
  const turns = mountTurns(turnChip, { board: page.board, onChange: page.reload });
  const reports = mountReports(bar.querySelector('#reports'), { board: page.board, onChange: page.reload });
  const check = mountCheck(bar.querySelector('#check'), { board: page.board });
  let live = false;
  let greeted = false;  // 첫 hello 를 받았나
  let helloSeq = null;  // 첫 읽기 중에 온 hello 의 마지막 차례 번호
  const connect = mountConnect(listening, { board: page.board, live: () => live });

  /* 시연 보드 띠: 맨 위 막대 바로 아래, 쪽의 흐름 안(붙박지 않고 닫는 단추 없음). 보드 답의 sample 이 true 일 때만 */
  const band = document.createElement('p');
  band.className = 'band';
  band.hidden = true;
  band.innerHTML = `<span class="band-tag">시연 보드</span>${BAND}`;
  bar.after(band);
  /* 자료 자리 한 줄: 꼬리말의 저작권 줄 바로 위. 보드 답의 place 가 있을 때만(옛 서버는 감춤), 폴더에 마우스를 올리면 절대 경로 */
  const footer = document.querySelector('.footer');
  const where = document.createElement('p');
  where.className = 'place';
  where.hidden = true;
  footer?.prepend(where);
  document.addEventListener('click', copyOnClick);

  /* 칩: 보고 있는 카드(나의 가리키기), 내 차례(보드 답의 myTurnCount, 기다리면 테두리 진하게), 안 읽은 댓글(화면이 셈),
     새로 끝난 일(보드 답의 reportCount, report.js), 점검 문제(check.js).
     첫 읽기가 그 hello 보다 옛것이면(그 사이 이벤트를 놓침) 한 번 더 읽음 */
  function render() {
    const data = page.board();
    if (!data) return;
    if (helloSeq !== null && data.lastSeq < helloSeq) page.reload();
    helloSeq = null;
    const mine = data.tickets.find(ticket => ticket.id === data.pointer?.me?.ticket);
    viewing.disabled = !mine;
    viewing.innerHTML = mine
      ? `<span class="swatch"></span>보고 있는 카드: <b>${escapeHtml(mine.id)}</b><span class="viewing-title">${escapeHtml(mine.title)}</span>`
      : '보고 있는 카드 없음';
    const count = countOf(data.myTurnCount);
    turnChip.classList.toggle('is-pending', count > 0);
    // 숫자와 단위는 한 덩이로(칩은 flex 라 조각마다 틈이 생김)
    turnChip.innerHTML = count ? `내 차례 <span><b>${count}</b>건</span>` : '내 차례 없음';
    const unread = countOf(page.unread());
    unreadChip.disabled = unread === 0;
    unreadChip.innerHTML = unread ? `<span class="mark">!</span>안 읽은 댓글 <span><b>${unread}</b>건</span>` : '안 읽은 댓글 없음';
    // 칩과 창은 조각마다: 보드 파일의 값(기록의 점검 · 듣는 대화 · 자리) 하나로 한 조각이 던져도 다른 조각은 그려지게
    safely(() => reports.render());
    safely(() => check.take(data.check));
    renderListening();
    band.hidden = data.sample !== true;
    safely(() => renderPlace(data));
  }

  /* AI 연결 칩(model.js 의 listenChip): 적는 AI 는 그 역할 색 점, 듣는 대화가 있으면 번지는 점, 그 밖은 흐린 점.
     듣는 대화도 정해 둔 명령 · 주소도 없으면 테두리를 진하게('내 차례'가 기다릴 때와 같은 모양, 알림 빨강은 안 씀). 열린 연결 창도 다시 그림.
     댓글 칸의 '닿는 대화' 줄(composer.js)도 듣는 대화를 보므로 함께 알림(listeners-changed).
     실시간 줄이 붙고 끊길 때도 부르므로 던지지 않게 한 조각으로(붙었다는 알림이 끊김으로 읽히지 않게) */
  const renderListening = () => safely(drawListening);
  function drawListening() {
    document.dispatchEvent(new Event('listeners-changed'));
    const data = page.board();
    if (!data && live) return;  // 이어졌지만 보드 답이 아직 없으면 "서버에 잇는 중" 그대로
    const chip = listenChip({ live, listeners: data?.listeners ?? [], person, delivery: data?.delivery });
    listening.classList.toggle('is-busy', chip.state === 'writing');
    listening.classList.toggle('is-off', !['writing', 'listening'].includes(chip.state));
    listening.classList.toggle('is-pending', chip.state === 'none');
    if (chip.state === 'writing') listening.style.setProperty('--dot', person(chip.role).color); else listening.style.removeProperty('--dot');
    listening.querySelector('.listening-text').textContent = chip.text;
    connect.render();
  }

  /* 자료 자리 한 줄: "티켓은 이 컴퓨터의 my-project/openticket 폴더에 …". 서버가 준 이름 · 경로는 글로만 넣음 */
  function renderPlace(data) {
    const place = placeOf(data);
    const key = place ? `${place.folder}\n${place.path}` : '';
    if (where.dataset.key === key) return;
    where.dataset.key = key;
    where.hidden = !place;
    if (!place) return;
    const folder = document.createElement('span');
    folder.className = 'place-folder';
    folder.textContent = place.folder;
    if (place.path) folder.title = place.path;
    where.replaceChildren('티켓은 이 컴퓨터의 ', folder, ' 폴더에 글 파일로 있어요. Open ticket은 이 폴더를 다른 곳에 올리지 않아요.');
  }

  viewing.addEventListener('click', () => page.onViewing(page.board()?.pointer?.me?.ticket));
  unreadChip.addEventListener('click', () => page.onUnread());
  // 도움말: 보드면 화면 안내를 바로, 다른 화면이면 보드로 가서 띄움(#tour)
  bar.querySelector('#help').addEventListener('click', () => (page.onHelp ? page.onHelp() : location.assign(`${api.withSession('index.html')}#tour`)));

  /* 실시간 줄: hello(다시 붙음) · event(누가 무엇을 함, 보드 점검 포함) · config(설정이 바뀜) · seen(새로 끝난 일을 봄) · pointer(가리키기) · listeners(듣는 세션) · error.
     줄은 같은 주소의 탭들이 나눠 씀(stream.js): 이끄는 탭이 바뀌거나 다시 붙으면 hello 가 옴.
     첫 hello 는 화면이 뜰 때 한 첫 읽기가 맞춤(두 번 읽지 않음). 그 뒤의 hello 에는 늘 다시 읽음:
     줄이 없던 사이(탭이 다 숨었던 때 등)에 바뀐 가리키기 · 듣는 세션은 이벤트 번호로 안 잡혀서.
     보드 점검은 보드 답의 check(render 에서)와 줄로 오는 board.checked 를 seq 로 견줘 새것을 보임.
     config 는 실린 설정을 바로 쓰지 않고 보드를 다시 읽음: 칸에서 옮겨진 카드와 새 칸이 한 판에 같이 와야 카드가 잠깐 "없는 칸"에 서지 않음.
     seen 은 다른 탭(이나 이 탭)이 새로 끝난 일 창을 열어 본 것: 보드를 다시 읽어 칩의 수를 맞추고, 열린 창의 목록도 다시 읽음 */
  api.openStream(message => {
    const data = page.board();
    if (message.kind === 'hello') {
      if (!data && !greeted) helloSeq = message.lastSeq;
      else page.reload();
      greeted = true;
    } else if (message.kind === 'event' || message.kind === 'config') {
      const { type, data: result, at, seq } = message.event ?? {};
      if (type === 'board.checked') check.take({ ...result, at, seq }, true);
      if (message.kind === 'event') page.onEvent?.(message.event ?? {});
      page.reload();
      turns.refresh();
      reports.refresh();
    } else if (message.kind === 'seen') {
      page.reload();
      reports.refresh();
    } else if (message.kind === 'pointer' && data) {
      data.pointer = message.pointer ?? {};
      page.onPointer?.();
      render();
    } else if (message.kind === 'listeners' && data) {
      data.listeners = message.listeners ?? [];
      page.onListeners?.();
      renderListening();
    } else if (message.kind === 'error') {
      showError(message.error ?? message);
    }
  }, isLive => {
    live = isLive;
    renderListening();
    safely(() => page.onLive?.(isLive));
  });

  // 높이 기록: 맨 위 막대(카드 · 칸으로 갈 때 막대 밑으로 숨지 않게), 시연 띠 · 꼬리말(보드의 칸 띠가 꼬리말까지 첫 화면 안에 들게. 숨으면 0)
  const sizes = new ResizeObserver(() => {
    const root = document.documentElement.style;
    root.setProperty('--topbar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    root.setProperty('--band-h', `${Math.ceil(band.getBoundingClientRect().height)}px`);
    if (footer) root.setProperty('--footer-h', `${Math.ceil(footer.getBoundingClientRect().height)}px`);
  });
  [bar, band, footer].forEach(node => node && sizes.observe(node));

  return { render };
}
