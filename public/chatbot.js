/* IT Study Desk — Siri conversational tutor, camera vision and voice */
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
      <span id="itd-voice-status">Ask by text, voice or photo</span>
      <div class="itd-chat-tool-actions">
        <button class="itd-chat-voice" id="itd-voice-toggle" type="button" aria-pressed="false">🎙 Start listening</button>
        <button class="itd-chat-new" id="itd-chat-new" type="button">＋ New chat</button>
      </div>
    </div>
    <div class="itd-chat-messages" id="itd-chat-messages" aria-live="polite">
      <div class="itd-chat-message"><div class="itd-chat-label">SIRI</div><div class="itd-chat-bubble">Hi! I'm Siri. Ask me anything, talk naturally, or send a photo of a question. 📚</div></div>
    </div>
    <div class="itd-chat-suggestions" id="itd-chat-suggestions">
      <button class="itd-chat-suggestion" type="button">Explain DBMS simply</button>
      <button class="itd-chat-suggestion" type="button">Help me plan my studies</button>
      <button class="itd-chat-suggestion" type="button">Find notes on Python</button>
    </div>
    <div class="itd-image-preview" id="itd-image-preview" hidden>
      <img id="itd-preview-image" alt="Selected question preview">
      <button id="itd-remove-image" type="button" aria-label="Remove image">×</button>
    </div>
    <form class="itd-chat-compose" id="itd-chat-form">
      <button class="itd-chat-media" id="itd-camera-open" type="button" aria-label="Take a photo" title="Take a photo">📷</button>
      <button class="itd-chat-media" id="itd-gallery-open" type="button" aria-label="Choose a photo" title="Choose a photo">＋</button>
      <textarea id="itd-chat-input" rows="1" maxlength="4000" placeholder="Message Siri..." aria-label="Your message"></textarea>
      <button id="itd-chat-send" type="submit" aria-label="Send message">➤</button>
      <input id="itd-camera-file" type="file" accept="image/*" capture="environment" hidden>
      <input id="itd-gallery-file" type="file" accept="image/*" hidden>
    </form>
    <div class="itd-chat-footnote">Camera access is used only when you choose to take a photo. AI can make mistakes.</div>
    <div class="itd-camera-modal" id="itd-camera-modal" hidden>
      <video id="itd-camera-video" autoplay playsinline></video>
      <div><button id="itd-camera-cancel" type="button">Cancel</button><button id="itd-camera-capture" type="button">Take photo</button></div>
    </div>
  `;
  document.body.append(launcher, panel);

  const $ = (selector) => panel.querySelector(selector);
  const messagesEl = $('#itd-chat-messages');
  const input = $('#itd-chat-input');
  const sendButton = $('#itd-chat-send');
  const form = $('#itd-chat-form');
  const suggestions = $('#itd-chat-suggestions');
  const voiceToggle = $('#itd-voice-toggle');
  const voiceStatus = $('#itd-voice-status');
  const cameraModal = $('#itd-camera-modal');
  const cameraVideo = $('#itd-camera-video');
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let conversation = [];
  let busy = false;
  let recognition = null;
  let voiceEnabled = false;
  let conversationByVoice = false;
  let waitingForQuestion = false;
  let recognitionActive = false;
  let recognitionStarting = false;
  let restartTimer = null;
  let pendingImage = null;
  let cameraStream = null;

  function addMessage(role, text, imageUrl) {
    const wrap = document.createElement('div');
    wrap.className = 'itd-chat-message' + (role === 'user' ? ' itd-user' : '');
    const label = document.createElement('div');
    label.className = 'itd-chat-label';
    label.textContent = role === 'user' ? 'YOU' : 'SIRI';
    const bubble = document.createElement('div');
    bubble.className = 'itd-chat-bubble';
    bubble.textContent = text;
    wrap.append(label);
    if (imageUrl) {
      const img = document.createElement('img');
      img.className = 'itd-chat-sent-image';
      img.src = imageUrl;
      img.alt = 'Photo sent with question';
      wrap.append(img);
    }
    if (text) wrap.append(bubble);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function scheduleRecognition() {
    if (!voiceEnabled || busy || !recognition) return;
    window.clearTimeout(restartTimer);
    restartTimer = window.setTimeout(startRecognition, 500);
  }

  function spokenText(text) {
    return String(text || '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/^#+\\s*/gm, '')
      .replace(/[`_~]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\n{2,}/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function speak(text) {
    if (!('speechSynthesis' in window) || !text) {
      scheduleRecognition();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText(text));
    utterance.lang = 'en-IN';
    utterance.rate = 1.04;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => /^en-IN$/i.test(v.lang)) || voices.find(v => /^en-/i.test(v.lang) && /Google|Natural|Neural/i.test(v.name));
    if (preferred) utterance.voice = preferred;
    utterance.onend = scheduleRecognition;
    utterance.onerror = scheduleRecognition;
    window.speechSynthesis.speak(utterance);
  }

  function updateVoiceUI() {
    voiceToggle.textContent = voiceEnabled ? '⏹ Stop listening' : '🎙 Start listening';
    voiceToggle.setAttribute('aria-pressed', String(voiceEnabled));
    voiceToggle.classList.toggle('is-listening', voiceEnabled);
    voiceStatus.textContent = !SpeechRecognition
      ? 'Voice needs Chrome or Edge'
      : voiceEnabled
        ? (busy ? 'Thinking…' : conversationByVoice ? 'Live conversation · speak naturally' : 'Listening for “Hey Siri”…')
        : 'Ask by text, voice or photo';
  }

  function stopRecognition() {
    if (!recognition) return;
    window.clearTimeout(restartTimer);
    if (recognitionActive || recognitionStarting) {
      try { recognition.stop(); } catch {}
    }
  }

  function startRecognition() {
    if (!recognition || !voiceEnabled || busy || recognitionActive || recognitionStarting) return;
    recognitionStarting = true;
    try { recognition.start(); }
    catch (error) {
      recognitionStarting = false;
      if (error && error.name !== 'InvalidStateError') voiceStatus.textContent = 'Could not start microphone. Check site permissions.';
    }
  }

  function handleTranscript(spoken) {
    if (!spoken || busy) return;
    const wakeMatch = spoken.match(/\b(?:hey\s+)?siri\b[,.!\s]*(.*)$/i);
    if (!conversationByVoice && !waitingForQuestion) {
      if (!wakeMatch) {
        voiceStatus.textContent = 'Listening… say “Hey Siri”';
        return;
      }
      panel.classList.add('itd-open');
      conversationByVoice = true;
      const question = wakeMatch[1].trim();
      if (question) sendMessage(question, true);
      else {
        waitingForQuestion = true;
        voiceStatus.textContent = 'Listening…';
        speak("I'm listening. Go ahead.");
      }
      updateVoiceUI();
      return;
    }
    const question = waitingForQuestion ? spoken : (wakeMatch ? wakeMatch[1].trim() : spoken);
    waitingForQuestion = false;
    if (question) sendMessage(question, true);
  }

  function enableVoice() {
    if (!SpeechRecognition) {
      addMessage('model', 'Voice recognition works best in the latest Chrome or Edge. You can still type or send a photo.');
      return;
    }
    if (!recognition) {
      recognition = new SpeechRecognition();
      recognition.lang = 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onstart = () => { recognitionStarting = false; recognitionActive = true; updateVoiceUI(); };
      recognition.onresult = (event) => {
        const pieces = [];
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            const transcript = String(event.results[i][0]?.transcript || '').trim();
            if (transcript) pieces.push(transcript);
          }
        }
        if (pieces.length) handleTranscript(pieces.join(' ').trim());
      };
      recognition.onerror = (event) => {
        recognitionStarting = false;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          voiceEnabled = false; conversationByVoice = false;
          voiceStatus.textContent = 'Microphone permission blocked';
          updateVoiceUI();
          addMessage('model', 'Allow microphone access in your browser site settings, then try again.');
        } else if (event.error === 'audio-capture') voiceStatus.textContent = 'No microphone detected';
        else if (event.error === 'network') voiceStatus.textContent = 'Speech service network error';
        else if (event.error !== 'no-speech' && event.error !== 'aborted') voiceStatus.textContent = 'Voice error: ' + event.error;
      };
      recognition.onend = () => {
        recognitionActive = false; recognitionStarting = false;
        if (voiceEnabled && !busy) scheduleRecognition();
      };
    }
    voiceEnabled = true; conversationByVoice = false; waitingForQuestion = false;
    updateVoiceUI(); startRecognition();
  }

  function disableVoice() {
    voiceEnabled = false; conversationByVoice = false; waitingForQuestion = false;
    stopRecognition();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    updateVoiceUI();
  }

  function setBusy(value) {
    busy = value; sendButton.disabled = value; input.disabled = value;
    sendButton.textContent = value ? '…' : '➤';
    if (value) stopRecognition(); else if (voiceEnabled) scheduleRecognition();
    updateVoiceUI();
  }

  function dataUrlToImage(dataUrl) {
    const [meta, data] = dataUrl.split(',');
    return { mimeType: (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg', data };
  }

  async function prepareImage(file) {
    if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file.');
    const sourceUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read that photo.'));
      reader.readAsDataURL(file);
    });
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not open that image.'));
      img.src = sourceUrl;
    });
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    pendingImage = dataUrlToImage(dataUrl);
    $('#itd-preview-image').src = dataUrl;
    $('#itd-image-preview').hidden = false;
    input.placeholder = 'Ask Siri about this photo...';
  }

  async function sendMessage(rawText, fromVoice = false) {
    const text = String(rawText || '').trim();
    if ((!text && !pendingImage) || busy) return;
    suggestions.style.display = 'none';
    panel.classList.add('itd-open');
    const image = pendingImage;
    const imageUrl = image ? 'data:' + image.mimeType + ';base64,' + image.data : '';
    addMessage('user', text || 'Please explain this picture.', imageUrl);
    conversation.push({ role: 'user', text: text || 'Please explain this picture.', ...(image ? { image } : {}) });
    pendingImage = null;
    $('#itd-image-preview').hidden = true;
    $('#itd-preview-image').removeAttribute('src');
    input.placeholder = 'Message Siri...';
    input.value = ''; input.style.height = 'auto';
    setBusy(true);
    const typing = document.createElement('div');
    typing.className = 'itd-chat-typing'; typing.textContent = 'Thinking…';
    messagesEl.appendChild(typing); messagesEl.scrollTop = messagesEl.scrollHeight;
    try {
      const response = await fetch('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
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

  async function openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      $('#itd-camera-file').click();
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      cameraVideo.srcObject = cameraStream;
      cameraModal.hidden = false;
      await cameraVideo.play();
    } catch (error) {
      addMessage('model', error.name === 'NotAllowedError'
        ? 'Camera permission was blocked. Allow camera access in your browser settings and try again.'
        : 'Could not open the camera. You can choose an existing photo instead.');
    }
  }

  function closeCamera() {
    if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null; cameraVideo.srcObject = null; cameraModal.hidden = true;
  }

  $('#itd-camera-open').addEventListener('click', openCamera);
  $('#itd-gallery-open').addEventListener('click', () => $('#itd-gallery-file').click());
  $('#itd-camera-file').addEventListener('change', async e => {
    try { await prepareImage(e.target.files[0]); } catch (err) { addMessage('model', err.message); }
    e.target.value = '';
  });
  $('#itd-gallery-file').addEventListener('change', async e => {
    try { await prepareImage(e.target.files[0]); } catch (err) { addMessage('model', err.message); }
    e.target.value = '';
  });
  $('#itd-camera-capture').addEventListener('click', async () => {
    if (!cameraVideo.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = cameraVideo.videoWidth; canvas.height = cameraVideo.videoHeight;
    canvas.getContext('2d').drawImage(cameraVideo, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    pendingImage = dataUrlToImage(dataUrl);
    $('#itd-preview-image').src = dataUrl;
    $('#itd-image-preview').hidden = false;
    closeCamera();
  });
  $('#itd-camera-cancel').addEventListener('click', closeCamera);
  $('#itd-remove-image').addEventListener('click', () => {
    pendingImage = null; $('#itd-image-preview').hidden = true; $('#itd-preview-image').removeAttribute('src');
  });

  launcher.addEventListener('click', () => { panel.classList.add('itd-open'); input.focus(); });
  $('#itd-chat-close').addEventListener('click', () => panel.classList.remove('itd-open'));
  $('#itd-chat-new').addEventListener('click', () => {
    conversation = []; pendingImage = null;
    $('#itd-image-preview').hidden = true;
    messagesEl.innerHTML = '';
    addMessage('model', 'New chat. What are we learning today?');
    suggestions.style.display = 'flex';
  });
  voiceToggle.addEventListener('click', () => voiceEnabled ? disableVoice() : enableVoice());
  form.addEventListener('submit', event => { event.preventDefault(); sendMessage(input.value); });
  input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 100) + 'px'; });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
  });
  suggestions.addEventListener('click', event => {
    const button = event.target.closest('.itd-chat-suggestion');
    if (button) sendMessage(button.textContent);
  });
  updateVoiceUI();
})();