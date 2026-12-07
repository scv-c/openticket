/* 안내서의 덤. 스크립트가 없어도 글 · 차례 · 문은 다 보이고 다님. 바깥으로 가는 요청 없음
   - 명령 블록의 복사 단추(제품 화면의 .copy-btn 모양, 글은 body 의 data-copy · data-copied)
   - 지금 읽는 번호 단계를 나의 색으로(지나온 단계는 글자색), 이 쪽에서 · 차례에서 지금 읽는 절을 진하게(누른 닻과 주소의 #… 도 따름)
   - 좁은 화면의 접힌 차례에서 이 쪽의 절을 누르면 접음 */
const { copy, copied } = document.body.dataset;

/* 복사: '$ ' 로 시작하는 줄은 $ 를 빼고 옮김. 클립보드를 못 쓰면 글을 골라 둠 */
for (const box of document.querySelectorAll('.code')) {
  let head = box.querySelector('.code-head');
  if (!head) {
    head = document.createElement('div');
    head.className = 'code-head';
    box.prepend(head);
  }
  const code = box.querySelector('code');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy-btn';
  button.textContent = copy;
  button.addEventListener('click', async () => {
    const text = code.textContent.split('\n').map(line => line.replace(/^\$ /, '')).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = copied;
      setTimeout(() => { button.textContent = copy; }, 1600);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
  });
  head.append(button);
}

/* 지금 단계: 화면 높이의 40~45% 띠에 걸린 단계 */
const steps = [...document.querySelectorAll('.step')];
if (steps.length) {
  const mark = now => steps.forEach((step, k) => {
    step.classList.toggle('is-now', k === now);
    step.classList.toggle('is-done', k < now);
  });
  const watch = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) mark(steps.indexOf(entry.target));
  }, { rootMargin: '-40% 0px -55% 0px' });
  steps.forEach(step => watch.observe(step));
}

/* 지금 읽는 절: 선을 지난 마지막 소제목. 이 쪽에서는 그 소제목, 차례는 그것이 든 ## 절을 진하게.
   선은 맨 위 막대 바로 아래. 쪽 끝의 한 화면 높이 안에서는 선이 화면 아래로 내려가, 맨 위까지 못 오르는 끝의 짧은 절도 차례로 지나고 끝에 닿으면 마지막 소제목.
   차례 · 이 쪽에서의 닻을 누르거나 주소의 #… 가 바뀌면(뒤로 가기 포함) 그 소제목을 잡아 둠. 닻으로 간 자리에서 스크롤이 움직이면 놓고 다시 스크롤 자리를 따름 */
const heads = [...document.querySelectorAll('.doc h2[id], .doc h3[id]')];
const links = [...document.querySelectorAll('.onpage a, .toc-sections a')];
if (heads.length && links.length) {
  // 닻(#…)의 소제목 id: 한글 닻은 인코딩된 꼴(%EB%8B%A4…)로 옴. 풀 수 없는 꼴이면 그대로
  const idOf = hash => {
    try { return decodeURIComponent(hash.slice(1)); } catch { return hash.slice(1); }
  };
  // 소제목마다 그것이 든 ## 절(차례에는 ## 만 있음), 링크마다 가리키는 id 와 놓인 곳(이 쪽에서 · 차례)
  const sectionOf = new Map();
  let section = null;
  for (const head of heads) {
    if (head.tagName === 'H2') section = head;
    sectionOf.set(head, section ?? head);
  }
  const targets = links.map(link => ({ link, id: idOf(link.hash), onPage: Boolean(link.closest('.onpage')) }));

  let held = null;
  let queued = false;
  const update = () => {
    queued = false;
    if (held?.y !== undefined && Math.abs(scrollY - held.y) > 1) held = null;
    const top = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 57) + 40;
    const max = document.documentElement.scrollHeight - innerHeight;
    const stretch = Math.min(innerHeight, max);
    const line = stretch > 0 ? top + (innerHeight - top) * Math.max(0, 1 - (max - scrollY) / stretch) : top;
    const current = held?.head ?? heads.filter(head => head.getBoundingClientRect().top <= line).at(-1);
    for (const { link, id, onPage } of targets) link.classList.toggle('is-now', id === (onPage ? current : sectionOf.get(current))?.id);
  };

  // 잡기: 닻으로 뛰어간 스크롤이 끝난 뒤(쪽을 다 받고 두 프레임 뒤)의 자리를 적어 둠. 닻이 소제목이 아니면 잡은 것을 놓음
  const hold = hash => {
    const head = heads.find(h => h.id === idOf(hash));
    held = head ? { head } : null;
    const mine = held;
    if (mine) {
      const settle = () => requestAnimationFrame(() => requestAnimationFrame(() => { mine.y = scrollY; }));
      if (document.readyState === 'complete') settle();
      else addEventListener('load', settle, { once: true });
    }
    update();
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('hashchange', () => hold(location.hash));
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) hold(link.hash);
  });
  hold(location.hash);
}

for (const narrow of document.querySelectorAll('.toc-narrow')) {
  narrow.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) narrow.open = false;
  });
}
