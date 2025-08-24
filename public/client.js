const socket = io();
const feed = document.getElementById('feed');
const input = document.getElementById('input');
const sendBtn = document.getElementById('send');

function el(tag, cls){ const e = document.createElement(tag); if(cls) e.className = cls; return e; }

function renderMessage(m){
  const row = el('div', 'msg');
  const meta = el('div', 'meta');
  const plat = el('span', `platform ${m.platform}`);
  plat.textContent = m.platform;
  const author = el('span', 'author');
  author.textContent = m.authorName || 'Unknown';
  const sep = document.createTextNode(' • ' + (new Date(m.ts)).toLocaleTimeString());
  meta.appendChild(plat); meta.appendChild(author); meta.appendChild(sep);
  const text = el('div');
  text.textContent = m.message;
  row.appendChild(meta); row.appendChild(text);
  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
}

socket.on('chat', renderMessage);

sendBtn.addEventListener('click', ()=>{
  const text = input.value.trim();
  if(!text) return;
  const checks = Array.from(document.querySelectorAll('.targets input[type="checkbox"]:checked'));
  const targets = checks.map(c=>c.value);
  socket.emit('send', { text, targets });
  input.value='';
});

input.addEventListener('keydown', (e)=>{
  if(e.key==='Enter'){ sendBtn.click(); }
});
