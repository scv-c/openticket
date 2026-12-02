/* 맨 위 막대(네 화면 같음): 이름(마크와 Open ticket) · 보기 바꾸기 · 보고 있는 카드 · 내 차례 · 안 읽은 댓글 · 새로 끝난 일 · 점검 문제(뒤의 둘은 있을 때만) · 듣는 중.
   실시간 줄(SSE)도 여기서 받음: 가리키기 · 듣는 세션은 보드 한 판에 바로 넣고 막대를 다시 그리며, 화면에는 훅으로 알림.
   설정이 바뀌면(config) 보드를 다시 읽음: 칸 · 확인 방식은 보드 답에 있어 화면마다 그것으로 다시 그림.
   mountTopbar(page) 의 page(화면이 넘기는 것):
   - board() 보드 한 판, unread() 안 읽은 댓글 수, reload() 다시 읽기(묶어서 부름)
   - onViewing(id) '보고 있는 카드' 칩을 누르면, onUnread() '안 읽은 댓글' 칩을 누르면
   - onEvent(event) · onPointer() · onListeners() 실시간 줄의 이벤트 · 가리키기 · 듣는 대화가 오면(셋 다 없어도 됨)
   돌려주는 것: render() 막대를 다시 그림 */
import * as api from './api.js';
import { personOf, subjectParticle, countOf } from './model.js';
import { escapeHtml, showError } from './ui.js';
import { mountTurns } from './turn.js';
import { mountReports } from './report.js';
import { mountCheck } from './check.js';

const VIEWS = [['index.html', '보드'], ['gantt.html', '일정'], ['people.html', '작업자별']];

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
    <span class="listening is-off" id="listening" role="status">
      <span class="listen-dot"></span><span class="listening-text">서버에 잇는 중</span>
    </span>`;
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
    reports.render();
    check.take(data.check);
    renderListening();
  }

  /* 듣는 중: 적는 AI 가 있으면 "기획자가 적는 중", 듣는 AI 가 있으면 "AI가 듣는 중", 없으면 "듣는 AI 없음", 끊기면 "다시 잇는 중".
     댓글 칸의 '닿는 대화' 줄(composer.js)도 듣는 대화를 보므로 함께 알림(listeners-changed) */
  function renderListening() {
    document.dispatchEvent(new Event('listeners-changed'));
    const listeners = page.board()?.listeners ?? [];
    const writer = listeners.find(listener => listener.state === 'writing');
    const anyone = listeners.some(listener => listener.state === 'listening');
    let text = '듣는 AI 없음';
    if (!live) text = '다시 잇는 중';
    else if (writer) text = `${person(writer.as).name}${subjectParticle(person(writer.as).name)} 적는 중`;
    else if (anyone) text = 'AI가 듣는 중';
    const busy = live && Boolean(writer);
    listening.classList.toggle('is-busy', busy);
    listening.classList.toggle('is-off', !live || (!writer && !anyone));
    if (busy) listening.style.setProperty('--dot', person(writer.as).color); else listening.style.removeProperty('--dot');
    listening.querySelector('.listening-text').textContent = text;
  }

  viewing.addEventListener('click', () => page.onViewing(page.board()?.pointer?.me?.ticket));
  unreadChip.addEventListener('click', () => page.onUnread());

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
  });

  // 맨 위 막대 높이 기록(카드 · 칸으로 갈 때 막대 밑으로 숨지 않게)
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
  }).observe(bar);

  return { render };
}
