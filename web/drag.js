/* 끌어 옮기기: 마우스로 누른 채 6px 넘게 움직이면 시작. 보드(칸)와 작업자별(구역)이 같이 씀.
   사본이 커서를 따라가고 놓일 자리에 빈 틀이 생김. 놓을 곳 찾기 · 빈 틀 자리 · 가장자리 밀기는 화면이 정함.
   놓으면 onDrop({id, target, prevId, nextId}) 로 알리기만 하고, 서버에 보내는 일은 부른 쪽이 함 */
let drag = null;
export const isDragging = () => Boolean(drag?.active);

/**
 * area 안의 카드([data-id])를 끌 수 있게 함. 다섯 콜백은 모두 넘겨야 함.
 * @param {HTMLElement} area 카드가 있는 곳
 * @param {object} hooks drag 는 지금 끄는 것({node, id, x, y, active, …})
 * @param {(x: number, y: number, drag: object) => object|null} hooks.findTarget 그 자리에서 받을 곳(칸 · 구역). 없으면 null
 * @param {(target: object|null, drag: object) => void} hooks.placeSlot 받을 곳에 빈 틀을 놓음
 * @param {(drag: object) => boolean} hooks.scrollEdge 커서가 가장자리면 밀고 true(계속 따라 밀게)
 * @param {(id: string) => void} hooks.onStart 6px 넘게 움직여 끌기가 시작되면
 * @param {(result: {id: string, target: object, prevId: string|null, nextId: string|null}) => void} hooks.onDrop 받을 곳에 놓으면(서버에 보내는 일은 여기서)
 * @param {() => void} hooks.onEnd 놓거나 그만두면 늘
 */
export function enableDrag(area, { findTarget, placeSlot, scrollEdge, onStart, onDrop, onEnd }) {
  area.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    const node = event.target.closest('.card');
    if (!node || event.target.closest('.pin')) return;
    drag = { node, id: node.dataset.id, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, active: false };
  });
  window.addEventListener('pointermove', event => {
    if (!drag) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.active) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
      start();
    }
    follow();
  });
  window.addEventListener('pointerup', () => { if (drag) finish(true); });
  window.addEventListener('pointercancel', () => { if (drag) finish(false); });
  window.addEventListener('blur', () => { if (drag) finish(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && drag?.active) finish(false); });

  /* 들기: 사본을 만들고 원래 자리에 빈 틀을 둠 */
  function start() {
    const rect = drag.node.getBoundingClientRect();
    drag.active = true;
    drag.dx = drag.startX - rect.left;
    drag.dy = drag.startY - rect.top;
    onStart(drag.id);

    drag.ghost = drag.node.cloneNode(true);
    drag.ghost.classList.add('ghost');
    drag.ghost.removeAttribute('tabindex');
    drag.ghost.setAttribute('aria-hidden', 'true');
    drag.ghost.style.width = `${rect.width}px`;
    document.body.append(drag.ghost);

    drag.slot = document.createElement('div');
    drag.slot.className = 'slot';
    drag.slot.style.height = `${rect.height}px`;
    drag.node.before(drag.slot);
    drag.node.classList.add('is-lifted');

    area.classList.add('is-dragging');
    document.body.classList.add('is-dragging');
    drag.raf = requestAnimationFrame(edgeScroll);
  }

  /* 사본이 커서를 따라가고, 받을 곳이 바뀌면 칠하고, 빈 틀 자리는 화면이 정함 */
  function follow() {
    drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
    const target = findTarget(drag.x, drag.y, drag);
    if (target !== drag.over) {
      drag.over?.classList.remove('is-target');
      target?.classList.add('is-target');
      drag.over = target;
    }
    placeSlot(target, drag);
  }

  function edgeScroll() {
    if (!drag?.active) return;
    if (scrollEdge(drag)) follow();
    drag.raf = requestAnimationFrame(edgeScroll);
  }

  /* 놓기 · 그만두기: 받을 곳과 빈 틀 앞뒤의 카드 번호를 알리고 다 치움 */
  function finish(drop) {
    const done = drag;
    drag = null;
    if (!done.active) return;
    cancelAnimationFrame(done.raf);
    const target = drop ? done.over : null;
    const neighbor = key => {
      let node = done.slot[key];
      while (node && (node.classList.contains('is-lifted') || !node.dataset.id)) node = node[key];
      return node?.dataset.id ?? null;
    };
    const result = target && { id: done.id, target, prevId: neighbor('previousElementSibling'), nextId: neighbor('nextElementSibling') };
    done.slot.remove();
    done.ghost.remove();
    done.node.classList.remove('is-lifted');
    done.over?.classList.remove('is-target');
    area.classList.remove('is-dragging');
    document.body.classList.remove('is-dragging');

    // 끈 뒤 따라오는 click 한 번은 카드 누르기로 치지 않음
    const swallow = event => event.stopPropagation();
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    if (result) onDrop(result);
    onEnd();
  }
}

/* 커서가 rect 안(둘레 6px 여유)에 있나 */
/* 점이 상자 안이거나 상자 둘레 6px 안인지(놓을 곳을 조금 넉넉히 잡음) */
export const near = (rect, x, y) => x >= rect.left - 6 && x <= rect.right + 6 && y >= rect.top - 6 && y <= rect.bottom + 6;
