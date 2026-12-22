/* IT Study Desk — Gemini AI Tutor */
(() => {
  const launcher = document.createElement('button');
  launcher.id = 'itd-chat-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'Open AI Tutor');
  launcher.innerHTML = '<span class="itd-bot-icon">✦</span><span>Ask AI Tutor</span>';

  const panel = document.createElement('section');
  panel.id = 'itd-chat-panel';
  panel.setAttribute('aria-label', 'AI Tutor chat');
  panel.innerHTML = `
    <header class="itd-chat-header">
      <div class="itd-chat-avatar">✦</div>
      <div class="itd-chat-heading"><strong>IT Study Desk AI Tutor</strong><span>Powered by Google Gemini</span></div>
      <button class="itd-chat-icon-btn" id="itd-chat-close" type="button" aria-label="Close chat">×</button>
    </header>
    <div class="itd-chat-tools"><span>Ask questions. Learn step by step.</span><button class="itd-chat-new" id="itd-chat-new" type="button">＋ New chat</button></div>
    <div class="itd-chat-messages" id="itd-chat-messages" aria-live="polite">
      <div class="itd-chat-message"><div class="itd-chat-label">AI TUTOR</div><div class="itd-chat-bubble">Hi! I'm your IT Study Desk AI Tutor. 👋

Ask me about B.Tech subjects, programming, exam preparation, or finding study materials. I'll explain things step by step.</div></div>
    </div>
    <div class="itd-chat-suggestions" id="itd-chat-suggestions">
      <button class="itd-chat-suggestion" type="button">Explain DBMS simply</button>
      <button class="itd-chat-suggestion" type="button">Help me plan my studies</button>
      <button class="itd-chat-suggestion" type="button">Find notes on Python</button>
    </div>
    <form class="itd-chat-compose" id="itd-chat-form">
      <textarea id="itd-chat-input" rows="1" maxlength="4000" placeholder="Message your AI Tutor..." aria-label="Your message"></textarea>
      <button id="itd-chat-send" type="submit" aria-label="Send message">➤</button>
    </form>
    <div class="itd-chat-footnote">AI can make mistakes. Verify important academic information.</div>
  `;
  document.body.append(launcher, panel);

  const messagesEl = panel.querySelector('#itd-chat-messages');
  const input = panel.querySelector('#itd-chat-input');
  const sendButton = panel.querySelector('#itd-chat-send');
  const form = panel.querySelector('#itd-chat-form');
  const suggestions = panel.querySelector('#itd-chat-suggestions');
  let conversation = [];
  let busy = false;

  function addMessage(role, text) {
    const wrap = document.createElement('div');
    wrap.className = 'itd-chat-message' + (role === 'user' ? ' itd-user' : '');
    const label = document.createElement('div');
    label.className = 'itd-chat-label';
    label.textContent = role === 'user' ? 'YOU' : 'AI TUTOR';
    const bubble = document.createElement('div');
    bubble.className = 'itd-chat-bubble';
    bubble.textContent = text;
    wrap.append(label, bubble);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setBusy(value) {
    busy = value;
    sendButton.disabled = value;
    input.disabled = value;
    sendButton.textContent = value ? '…' : '➤';
  }

  async function sendMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || busy) return;
    suggestions.style.display = 'none';
    addMessage('user', text);
    conversation.push({ role: 'user', text });
    input.value = '';
    input.style.height = 'auto';
    setBusy(true);
    const typing = document.createElement('div');
    typing.className = 'itd-chat-typing';
    typing.textContent = 'Gemini is thinking…';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversation })
      });
      const data = await response.json().catch(() => ({}));
      typing.remove();
      if (!response.ok) throw new Error(data.error || 'The AI Tutor is temporarily unavailable.');
      const reply = String(data.reply || '').trim();
      if (!reply) throw new Error('Gemini returned an empty response. Please try again.');
      conversation.push({ role: 'model', text: reply });
      if (conversation.length > 12) conversation = conversation.slice(-12);
      addMessage('model', reply);
    } catch (error) {
      typing.remove();
      addMessage('model', error.message || 'Sorry, I could not connect. Please try again.');
      conversation.pop();
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  launcher.addEventListener('click', () => {
    panel.classList.add('itd-open');
    input.focus();
  });
  panel.querySelector('#itd-chat-close').addEventListener('click', () => panel.classList.remove('itd-open'));
  panel.querySelector('#itd-chat-new').addEventListener('click', () => {
    conversation = [];
    messagesEl.innerHTML = '';
    addMessage('model', "New chat started! What would you like to learn today?");
    suggestions.style.display = 'flex';
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(input.value);
  });
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 100) + 'px';
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  suggestions.addEventListener('click', (event) => {
    const button = event.target.closest('.itd-chat-suggestion');
    if (button) sendMessage(button.textContent);
  });
})();
