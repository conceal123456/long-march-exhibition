import '../styles/question-sheet.css';

export const escapeHtml = value => String(value ?? '').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const letters = 'ABCD';
const two = n=>String(n).padStart(2,'0');

export function questionSheet({questions, answers, current}, review=false) {
  const q=questions[current], selected=answers.get(q.id), total=questions.length;
  const missing=questions.findIndex(item=>!answers.has(item.id));
  const done=missing===-1;
  const last=current===total-1;
  const next=last&&!done&&!review ? missing : current+1;
  const mark=selected===q.answer;
  return `<section class="exam" aria-label="${review?'答题解析':'随堂答题'}">
    <nav aria-label="题目导航">
      ${questions.map((item,i)=>{
        const filled=answers.has(item.id);
        const state=review?(answers.get(item.id)===item.answer?'right':'miss'):filled?'filled':'';
        return `<button type="button" class="${state}" data-step-question="${i}" aria-label="第${i+1}题，${review?(state==='right'?'正确':'错误'):filled?'已答':'未答'}" ${current===i?'aria-current="step"':''}>
          <span>${two(i+1)}</span><i></i>${review?(state==='right'?'✓':'×'):filled?'✓':''}</button>`;
      }).join('')}
    </nav>
    <div class="question-meta"><strong>${escapeHtml(q.topic)}</strong><span>${review?'答题解析':'单项选择'}　/　${two(current+1)} · ${two(total)}</span></div>
    <h2>${escapeHtml(q.question)}</h2>
    <div class="answers">
      ${q.options.map((opt,i)=>{
        const state=review?(i===q.answer?'right':i===selected?'miss':''):i===selected?'chosen':'';
        return `<button type="button" class="answer ${state}" data-answer="${i}" aria-pressed="${i===selected}" ${review?'disabled':''}>
          <b>${letters[i]}</b><span>${escapeHtml(opt)}</span><i>${state==='miss'?'×':state?'✓':''}</i>
        </button>`;
      }).join('')}
    </div>
    ${review?`<div class="insight ${mark?'right':'miss'}"><strong>${mark?'回答正确':'正确答案为 '+letters[q.answer]}</strong>　${escapeHtml(q.explain)}</div>`:''}
    <footer>
      <button type="button" data-step-question="${current-1}" ${current?'':'disabled'}>←　上一题</button>
      <span>${review?'逐题回顾':'已答 '+answers.size+' / '+total}</span>
      ${review&&last?'<button class="continue" data-exam-action="redraw">再来一轮　↻</button>':
         done&&!review?'<button class="continue" data-exam-action="submit">提交答卷　→</button>':
         `<button class="continue" data-step-question="${next}" ${!review&&selected===undefined?'disabled':''}>${last?'补答第 '+(next+1)+' 题':'下一题'}　→</button>`}
    </footer>
  </section>`;
}

export function bindSheet(app, actions) {
  app.root.addEventListener('click', e=>{
    const btn=e.target.closest('.exam button');
    if(!btn||btn.disabled) return;
    const {answer,stepQuestion,examAction}=btn.dataset;
    if(examAction) return actions[examAction]();
    if(answer!=null){
      app.answers.set(app.questions[app.current].id,Number(answer));
      app._render();
      app.root.querySelector(`[data-answer="${answer}"]`)?.focus({preventScroll:true});
    } else if(stepQuestion!=null){
      app.current=Number(stepQuestion);
      app._render();
      window.scrollTo(0,0);
      app.root.querySelector('.exam [aria-current]')?.focus({preventScroll:true});
    }
  });
}
