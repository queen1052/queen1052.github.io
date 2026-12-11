'use strict';

const form = document.querySelector('#ballot');
const submit = form.querySelector('button');
const verdict = document.querySelector('#verdict');
const headline = document.querySelector('#result');
const reason = document.querySelector('#reason');
const copy = document.querySelector('#copy');
const status = document.querySelector('#status');
const shareLink = document.querySelector('#share-link');
const canonical = document.querySelector('link[rel=canonical]').href;

const results = {
  A: ['민지에게 없던 일이 생겼습니다.', 'A에는 “민지가 금요일까지 초안을 준비합니다”라는 문장이 들어갔어요. 팀에 보낼 수 있는 건 B입니다.'],
  B: ['보내도 됩니다.', 'B는 의견을 결정으로 바꾸지 않았고, 민지가 실제로 맡은 링크 공유도 남겼어요.'],
  C: ['달력에 없던 약속이 생겼습니다.', 'C는 검토 날짜를 확정해버렸고 링크 공유도 지웠어요. 팀에 보낼 수 있는 건 B입니다.'],
};

form.addEventListener('change', () => {
  submit.disabled = false;
  verdict.hidden = true;
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const picked = new FormData(form).get('note');
  if (!Object.hasOwn(results, picked)) return;
  const [title, detail] = results[picked];
  headline.textContent = title;
  reason.textContent = detail;
  verdict.hidden = false;
  headline.focus({ preventScroll: true });
  verdict.scrollIntoView({ block: 'start' });
});

document.querySelector('#retry').addEventListener('click', () => {
  form.reset();
  verdict.hidden = true;
  submit.disabled = true;
  form.querySelector('input').focus();
});

copy.disabled = false;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(canonical);
    shareLink.hidden = true;
    status.textContent = '링크를 복사했습니다.';
  } catch {
    shareLink.value = canonical;
    shareLink.hidden = false;
    shareLink.focus();
    shareLink.select();
    status.textContent = '아래 주소를 선택해 복사하세요.';
  }
});
window.addEventListener('pageshow', () => {
  submit.disabled = !form.querySelector('input:checked');
});
