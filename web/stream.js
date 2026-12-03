/* 실시간 줄(SSE). 브라우저는 한 서버에 연결을 6개까지만 열어, 탭마다 줄을 하나씩 물면 탭이 여섯 개쯤부터
   새 탭의 보드 읽기가 끝없이 기다리고, 이미 뜬 탭도 다시 읽기를 못 해 멈춤. 그래서 같은 주소의 탭들이 줄 하나를 나눠 씀(shareStream).
   - 줄은 탭 하나(Web Locks 로 뽑힌 '이끄는 탭')만 열고, 받은 것을 BroadcastChannel 로 나머지 탭에 보냄. 이끄는 탭이 닫히거나 다른 화면으로 가면
     기다리던 탭이 이어받아, 마지막으로 받은 이벤트 번호부터 다시 받음(Last-Event-ID)
   - 일꾼(SharedWorker)에 줄을 맡기지 않는 까닭: Claude 앱 미리보기에서 일꾼의 fetch 와 모듈 가져오기가 막힘
   - 숨은 탭이 저마다 줄을 놓는 것만으로 풀지 않는 까닭: Claude 앱 미리보기의 뒤 탭은 숨김(hidden)으로 안 잡혀 탭마다 줄을 그대로 묾
   - BroadcastChannel · Web Locks 가 없는 브라우저는 탭마다 제 줄(readStream) */
import { t } from './i18n.js';

/**
 * 줄 하나 읽기: EventSource 는 머리글을 못 붙여 fetch 로 읽음.
 * 끊기면 1초부터 10초까지 늘려 가며 다시 붙고, 마지막으로 받은 id 를 Last-Event-ID 로 보내 놓친 이벤트를 다시 받음.
 * @param {object} headers 요청 머리글(누가 · 어디서 했는지 밝힘)
 * @param {(message: object) => void} onMessage 줄마다 JSON 하나
 * @param {(live: boolean) => void} onLive 붙으면 true, 끊기면 false
 * @param {string|null} [lastId=null] 처음 붙을 때 보낼 Last-Event-ID(이어받는 탭이 씀)
 * @returns {{stop: () => void, start: () => void}} stop 은 줄을 놓고 다시 붙지 않음, start 는 놓은 줄을 다시 엶
 */
export function readStream(headers, onMessage, onLive, lastId = null) {
  let delay = 1000;
  let retry = null;
  let current = null;

  async function connect() {
    const controller = new AbortController();
    current = controller;
    try {
      const sent = { ...headers, Accept: 'text/event-stream' };
      if (lastId) sent['Last-Event-ID'] = lastId;
      const response = await fetch('/api/stream', { headers: sent, cache: 'no-store', signal: controller.signal });
      if (!response.ok || !response.body) throw new Error(`stream ${response.status}`);
      onLive(true);
      delay = 1000;
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value.replace(/\r\n?/g, '\n');
        let end;
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const data = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('id:')) lastId = line.slice(3).trim();
            else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
          }
          if (!data.length) continue;
          try { onMessage(JSON.parse(data.join('\n'))); } catch (error) { console.warn(t('api.streamUnreadable'), error); }
        }
      }
    } catch { /* 끊김: 아래에서 다시 붙음 */ }
    onLive(false);
    if (controller.signal.aborted) return;
    retry = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 10000);
  }

  connect();
  return {
    stop() { clearTimeout(retry); current?.abort(); },
    start() { delay = 1000; connect(); },
  };
}

/* 같은 주소의 탭들이 줄 하나를 나눠 씀(readStream 과 같은 onMessage · onLive 를 받고, 돌려주는 것은 없음: 쪽을 떠나면 스스로 놓음). 채널에 오가는 것:
   { message } 이끄는 탭이 받은 줄 한 줄 · { live } 이끄는 탭의 줄이 붙고 끊김 ·
   { ask } 새로 뜬 탭이 지금 상태를 물음 → { answer, live, hello } 이끄는 탭이 그 탭에만 답함(지금까지의 hello: 처음 읽은 보드와 견줘 놓친 이벤트가 있으면 다시 읽게).
   이끄는 탭은 보이는 탭 가운데서만 뽑음: 숨은 탭은 브라우저가 타이머를 늦추거나 얼려 줄을 제때 못 이어서.
   숨으면 줄과 잠금을 놓고, 다시 보이면 차례를 청함. 다 숨으면 줄이 없다가, 보이는 탭이 생기면 마지막 번호부터 다시 받아 나눔 */
export function shareStream(headers, onMessage, onLive) {
  const NAME = 'openticket-stream';
  const me = crypto.randomUUID?.() ?? String(Math.random());
  const page = globalThis.document;  // 이 탭의 문서(없으면 늘 보이는 탭으로 침)
  const hidden = () => page?.hidden === true;
  let channel = null;
  let stream = null;   // 이끄는 탭이면 줄
  let release = null;  // 이끄는 탭이면 잠금을 놓는 함수
  let waiting = null;  // 잠금 차례를 기다리는 중이면 그만두는 신호
  let live = false;
  let hello = null;    // 서버의 마지막 hello. 이벤트가 오면 lastSeq 를 올려 둠
  let lastSeq = null;  // 마지막으로 받은 이벤트 번호: 이어받을 때 이 번호 다음부터 받음

  /* 받은 줄 한 줄을 이 탭에 넘기고 hello · 이벤트 번호를 적어 둠 */
  function take(message) {
    if (message.kind === 'hello') hello = message;
    const seq = message.kind === 'event' ? message.event?.seq : null;
    if (seq) {
      lastSeq = Math.max(lastSeq ?? 0, seq);
      if (hello) hello = { ...hello, lastSeq: Math.max(hello.lastSeq, seq) };
    }
    onMessage(message);
  }
  const setLive = isLive => { live = isLive; onLive(isLive); };

  /* 이끄는 탭이 됨: 줄을 열어 받은 것을 이 탭과 채널에 보냄. 잠금은 숨거나 떠날 때까지 쥠.
     차례가 왔을 때 이미 숨었거나 떠났거나 줄을 쥐고 있으면(청한 것이 겹침) 바로 놓아 다음 탭에 넘김.
     스스로 놓은 줄의 끊김은 알리지 않음: 다음 탭이 곧 이어받는데 다른 탭에 '다시 잇는 중'이 깜빡이지 않게 */
  function lead() {
    waiting = null;
    if (stream || !channel || hidden()) return Promise.resolve();
    return new Promise(resolve => {
      release = resolve;
      const mine = readStream(headers, message => {
        take(message);
        channel?.postMessage({ message });
      }, isLive => {
        if (stream !== mine) return;
        setLive(isLive);
        channel?.postMessage({ live: isLive });
      }, lastSeq);
      stream = mine;
    });
  }

  /* 이끌 차례를 청함(보이는 탭만, 이미 이끌거나 기다리는 중이면 그대로) */
  function want() {
    if (stream || waiting || !channel || hidden()) return;
    const signal = (waiting = new AbortController()).signal;
    navigator.locks.request(NAME, { signal }, lead).catch(() => {});
  }

  /* 이끌기를 그만둠: 기다리던 차례를 거두고, 이끄는 탭이면 줄과 잠금을 놓아 다음 탭이 이어받게 */
  function stepDown() {
    waiting?.abort();
    waiting = null;
    stream?.stop();
    stream = null;
    release?.();
    release = null;
  }

  function join() {
    channel = new BroadcastChannel(NAME);
    channel.onmessage = ({ data }) => {
      if (data.ask) {
        if (stream) channel.postMessage({ answer: data.ask, live, hello });
      } else if (data.answer) {
        if (data.answer !== me) return;
        setLive(data.live);
        if (data.hello) take(data.hello);
      } else if ('live' in data) {
        setLive(data.live);
      } else if (data.message) {
        take(data.message);
      }
    };
    want();
    channel.postMessage({ ask: me });
  }

  /* 탭을 떠남(닫기 · 다른 화면 · 뒤로 가기용으로 남겨 둠) */
  function leave() {
    stepDown();
    channel?.close();
    channel = null;
  }

  addEventListener('pagehide', leave);
  addEventListener('pageshow', event => { if (event.persisted) join(); });
  page?.addEventListener('visibilitychange', () => (hidden() ? stepDown() : want()));
  join();
}
