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
const challenge = '오전 7시, 받은편지함에 메일 세 통. 너라면 어느 메일에 지금 답할래?\n' + canonical;

const results = {
  A: ['제목의 ‘긴급’에 걸렸어요.', '운영팀 메일은 공유용입니다. 지금 답할 건 C예요.'],
  B: ['이미 끝난 일을 다시 열었어요.', '어제는 승인 요청이었지만 새 답장이 일을 닫았어요. 지금 답할 건 C예요.'],
  C: ['맞아요. 09:30까지 기다리면 늦어요.', '지금 필요한 건 배포 보고서가 아니라 담당자 이름 한 줄이에요.'],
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
    await navigator.clipboard.writeText(challenge);
    shareLink.hidden = true;
    status.textContent = '도전장을 복사했습니다.';
  } catch {
    shareLink.value = challenge;
    shareLink.hidden = false;
    shareLink.focus();
    shareLink.select();
    status.textContent = '아래 도전장을 선택해 복사하세요.';
  }
});
window.addEventListener('pageshow', () => {
  submit.disabled = !form.querySelector('input:checked');
});
