/* IT Study Desk — Siri AI Tutor with browser voice wake phrase */
(() => {
  const launcher = document.createElement('button');
  launcher.id = 'itd-chat-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'Open Siri assistant');
  launcher.innerHTML = '<span class="itd-bot-icon">✦</span><span>Ask Siri</span>';

  const panel = document.createElement('section');
  panel.id = 'itd-chat-panel';
  panel.setAttribute('aria-label', 'Siri assistant chat');
  panel.innerHTML = `
    <header class="itd-chat-header">
      <div class="itd-chat-avatar">✦</div>
      <div class="itd-chat-heading"><strong>Siri · IT Study Desk</strong><span>Your AI study companion</span></div>
      <button class="itd-chat-icon-btn" id="itd-chat-close" type="button" aria-label="Close chat">×</button>
    </header>
    <div class="itd-chat-tools">
      <span id="itd-voice-status">Text and voice chat</span>
      <div class="itd-chat-tool-actions">
        <button class="itd-chat-voice" id="itd-voice-toggle" type="button" aria-pressed="false">🎙 Enable Hey Siri</button>
        <button class="itd-chat-new" id="itd-chat-new" type="button">＋ New chat</button>
      </div>
    </div>
    <div class="itd-chat-messages" id="itd-chat-messages" aria-live="polite">
      <div class="itd-chat-message"><div class="itd-chat-label">SIRI</div><div class="itd-chat-bubble">Hi! I'm Siri, your IT Study Desk assistant. 👋

Ask me about B.Tech subjects, programming, exam preparation, or finding study materials. Type a message or enable voice and say “Hey Siri” to talk to me.</div></div>
    </div>
    <div class="itd-chat-suggestions" id="itd-chat-suggestions">
      <button class="itd-chat-suggestion" type="button">Explain DBMS simply</button>
      <button class="itd-chat-suggestion" type="button">Help me plan my studies</button>
      <button class="itd-chat-suggestion" type="button">Find notes on Python</button>
    </div>
    <form class="itd-chat-compose" id="itd-chat-form">
      <textarea id="itd-chat-input" rows="1" maxlength="4000" placeholder="Message Siri..." aria-label="Your message"></textarea>
      <button id="itd-chat-send" type="submit" aria-label="Send message">➤</button>
    </form>
    <div class="itd-chat-footnote">AI can make mistakes. Verify important academic information. Voice works while this page is open.</div>
  `;
  document.body.append(launcher, panel);

  const messagesEl = panel.querySelector('#itd-chat-messages');
  const input = panel.querySelector('#itd-chat-input');
  const sendButton = panel.querySelector('#itd-chat-send');
  const form = panel.querySelector('#itd-chat-form');
  const suggestions = panel.querySelector('#itd-chat-suggestions');
  const voiceToggle = panel.querySelector('#itd-voice-toggle');
  const voiceStatus = panel.querySelector('#itd-voice-status');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let conversation = [];
  let busy = false;
  let recognition = null;
  let voiceEnabled = false;
  let conversationByVoice = false;
  let waitingForQuestion = false;

  function addMessage(role, text) {
    const wrap = document.createElement('div');
    wrap.className = 'itd-chat-message' + (role === 'user' ? ' itd-user' : '');
    const label = document.createElement('div');
    label.className = 'itd-chat-label';
    label.textContent = role === 'user' ? 'YOU' : 'SIRI';
    const bubble = document.createElement('div');
    bubble.className = 'itd-chat-bubble';
    bubble.textContent = text;
    wrap.append(label, bubble);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function speak(text) {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }

  function updateVoiceUI() {
    voiceToggle.textContent = voiceEnabled ? '⏹ Stop voice' : '🎙 Enable Hey Siri';
    voiceToggle.setAttribute('aria-pressed', String(voiceEnabled));
    voiceToggle.classList.toggle('is-listening', voiceEnabled);
    voiceStatus.textContent = !SpeechRecognition
      ? 'Voice recognition is not supported in this browser'
      : voiceEnabled
        ? (conversationByVoice ? 'Live voice chat active · say your next question' : 'Listening for “Hey Siri”…')
        : 'Text and voice chat';
  }

  function stopRecognition() {
    if (!recognition) return;
    try { recognition.stop(); } catch {}
  }

  function startRecognition() {
    if (!recognition || !voiceEnabled || busy) return;
    try { recognition.start(); } catch {}
  }

  function enableVoice() {
    if (!SpeechRecognition) {
      addMessage('model', 'Voice recognition is not available in this browser. Please try Google Chrome or Microsoft Edge, or continue using text chat.');
      return;
    }
    if (!recognition) {
      recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const result = event.results[event.results.length - 1];
        if (!result || !result.isFinal) return;
        const spoken = String(result[0].transcript || '').trim();
        if (!spoken) return;
        const wakeMatch = spoken.match(/\b(?:hey\s+)?siri\b[,.!\s]*(.*)$/i);
        if (!conversationByVoice && !waitingForQuestion) {
          if (!wakeMatch) return;
          panel.classList.add('itd-open');
          conversationByVoice = true;
          const question = wakeMatch[1].trim();
          if (question) sendMessage(question, true);
          else {
            waitingForQuestion = true;
            voiceStatus.textContent = 'Siri is listening for your question…';
            speak("I'm listening. What would you like to know?");
          }
          updateVoiceUI();
          return;
        }
        const question = waitingForQuestion
          ? spoken
          : (wakeMatch ? wakeMatch[1].trim() : spoken);
        waitingForQuestion = false;
        if (question) sendMessage(question, true);
      };
      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          voiceEnabled = false;
          conversationByVoice = false;
          updateVoiceUI();
          voiceStatus.textContent = 'Microphone permission was blocked';
          addMessage('model', 'Please allow microphone access in your browser settings, then enable voice again.');
        }
      };
      recognition.onend = () => {
        if (voiceEnabled && !busy) {
          updateVoiceUI();
          window.setTimeout(startRecognition, 350);
        }
      };
    }
    voiceEnabled = true;
    conversationByVoice = false;
    waitingForQuestion = false;
    updateVoiceUI();
    startRecognition();
  }

  function disableVoice() {
    voiceEnabled = false;
    conversationByVoice = false;
    waitingForQuestion = false;
    stopRecognition();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    updateVoiceUI();
  }

  function setBusy(value) {
    busy = value;
    sendButton.disabled = value;
    input.disabled = value;
    sendButton.textContent = value ? '…' : '➤';
    if (value) stopRecognition();
    else if (voiceEnabled) startRecognition();
  }

  async function sendMessage(rawText, fromVoice = false) {
    const text = String(rawText || '').trim();
    if (!text || busy) return;
    suggestions.style.display = 'none';
    panel.classList.add('itd-open');
    addMessage('user', text);
    conversation.push({ role: 'user', text });
    input.value = '';
    input.style.height = 'auto';
    setBusy(true);
    const typing = document.createElement('div');
    typing.className = 'itd-chat-typing';
    typing.textContent = 'Siri is thinking…';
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
      if (!response.ok) throw new Error(data.error || 'Siri is temporarily unavailable. Please try again.');
      const reply = String(data.reply || '').trim();
      if (!reply) throw new Error('Siri returned an empty response. Please try again.');
      conversation.push({ role: 'model', text: reply });
      if (conversation.length > 12) conversation = conversation.slice(-12);
      addMessage('model', reply);
      if (fromVoice) speak(reply);
    } catch (error) {
      typing.remove();
      const message = error.message || 'Sorry, I could not connect. Please try again.';
      addMessage('model', message);
      if (fromVoice) speak(message);
      conversation.pop();
    } finally {
      setBusy(false);
      if (!fromVoice) input.focus();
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
    addMessage('model', 'New chat started! What would you like to learn today?');
    suggestions.style.display = 'flex';
  });
  voiceToggle.addEventListener('click', () => voiceEnabled ? disableVoice() : enableVoice());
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
  updateVoiceUI();
})();
