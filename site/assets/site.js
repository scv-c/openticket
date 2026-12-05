/* 안내서의 덤. 스크립트가 없어도 글 · 차례 · 문은 다 보이고 다님. 바깥으로 가는 요청 없음
   - 명령 블록의 복사 단추(제품 화면의 .copy-btn 모양, 글은 body 의 data-copy · data-copied)
   - 지금 읽는 번호 단계를 나의 색으로(지나온 단계는 글자색), 이 쪽에서 · 차례에서 지금 읽는 절을 진하게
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

/* 지금 읽는 절: 맨 위 막대 바로 아래를 지난 마지막 소제목. 이 쪽에서와 차례의 같은 닻을 진하게 */
const heads = [...document.querySelectorAll('.doc h2[id], .doc h3[id]')];
const links = [...document.querySelectorAll('.onpage a, .toc-sections a')];
if (heads.length && links.length) {
  let queued = false;
  const update = () => {
    queued = false;
    const line = (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top-h')) || 57) + 40;
    const current = heads.filter(head => head.getBoundingClientRect().top <= line).at(-1);
    for (const link of links) link.classList.toggle('is-now', Boolean(current) && decodeURIComponent(link.hash.slice(1)) === current.id);
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
  update();
}

for (const narrow of document.querySelectorAll('.toc-narrow')) {
  narrow.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) narrow.open = false;
  });
}
