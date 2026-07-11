(function() {
  const CHAT_HISTORY_KEY = 'autorig_chat_history';

  // Inject CSS link if not already present
  if (!document.querySelector('link[href="/css/chatbot.css"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/css/chatbot.css';
    document.head.appendChild(link);
  }

  // Create UI
  const wrapper = document.createElement('div');
  wrapper.className = 'chatbot-wrapper';
  wrapper.style.display = 'none'; // Hidden by default
  wrapper.innerHTML = `
    <button id="chatbot-toggle" class="chatbot-toggle-btn" title="AUTORIG Assistant">🤖</button>
    <div id="chatbot-window" class="chatbot-window">
      <div class="chatbot-header">
        <h3>🤖 AUTORIG Assistant</h3>
        <button id="chatbot-close" class="chatbot-close-btn">&times;</button>
      </div>
      <div id="chatbot-messages" class="chatbot-messages">
        <!-- Messages will appear here -->
      </div>
      <div class="chatbot-input-area">
        <input type="text" id="chatbot-input" class="chatbot-input" placeholder="Ask about builds, GPUs..." autocomplete="off" />
        <button id="chatbot-send" class="chatbot-send-btn">➤</button>
      </div>
    </div>
  `;
  document.body.appendChild(wrapper);

  const toggleBtn = document.getElementById('chatbot-toggle');
  const closeBtn = document.getElementById('chatbot-close');
  const chatWindow = document.getElementById('chatbot-window');
  const messageContainer = document.getElementById('chatbot-messages');
  const inputField = document.getElementById('chatbot-input');
  const sendBtn = document.getElementById('chatbot-send');

  let isOpen = sessionStorage.getItem('autorig_chatbot_open') === 'true';

  // Check authentication before showing chatbot
  fetch('/api/auth/me', { credentials: 'include' })
    .then(res => {
      if (res.ok) {
        wrapper.style.display = 'block';
        if (isOpen) {
          chatWindow.classList.add('open');
          setTimeout(() => {
            if (messageContainer.children.length === 0) showGreeting();
            scrollToBottom();
          }, 100);
        }
      } else {
        sessionStorage.setItem('autorig_chatbot_open', 'false'); // ensure it stays closed if not auth
      }
    })
    .catch(() => {});

  toggleBtn.addEventListener('click', () => {
    isOpen = !isOpen;
    sessionStorage.setItem('autorig_chatbot_open', isOpen);
    if (isOpen) {
      chatWindow.classList.add('open');
      inputField.focus();
      if (messageContainer.children.length === 0) {
        showGreeting();
      }
      scrollToBottom();
    } else {
      chatWindow.classList.remove('open');
    }
  });

  closeBtn.addEventListener('click', () => {
    isOpen = false;
    sessionStorage.setItem('autorig_chatbot_open', 'false');
    chatWindow.classList.remove('open');
  });

  inputField.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSend();
  });
  sendBtn.addEventListener('click', handleSend);

  function loadHistory() {
    try {
      const history = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY));
      if (history && history.length > 0) {
        history.forEach(msg => {
          if (msg.sender === 'user') appendUserMessage(msg.text, false);
          else appendBotMessage(msg.text, msg.data, false);
        });
        return true;
      }
    } catch(e) {}
    return false;
  }

  function saveHistory(sender, text, data = null) {
    try {
      let history = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY)) || [];
      history.push({ sender, text, data });
      if (history.length > 50) history = history.slice(history.length - 50);
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(history));
    } catch(e) {}
  }

  function showGreeting() {
    const hasHistory = loadHistory();
    if (!hasHistory) {
      appendBotMessage("Hello! I am your AUTORIG AI Assistant. How can I help you build your dream PC today?", {
        type: "quick_replies",
        replies: ["Suggest a gaming PC under 60k", "Top GPUs under ₹40,000", "Show my builds"]
      });
    }
  }

  async function handleSend() {
    const text = inputField.value.trim();
    if (!text) return;
    
    inputField.value = '';
    appendUserMessage(text);
    
    showTyping();
    try {
      const response = await fetch('/api/chatbot/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const data = await response.json();
      removeTyping();
      appendBotMessage(data.reply, data.data);
    } catch (e) {
      removeTyping();
      appendBotMessage("Sorry, I'm having trouble connecting to the mainframe right now.");
    }
  }

  function appendUserMessage(text, save = true) {
    const div = document.createElement('div');
    div.className = 'chat-msg user';
    div.textContent = text;
    messageContainer.appendChild(div);
    if (save) saveHistory('user', text);
    scrollToBottom();
  }

  function appendBotMessage(text, data = null, save = true) {
    const div = document.createElement('div');
    div.className = 'chat-msg bot';
    
    // Parse markdown-like bold (**)
    let formattedText = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    div.innerHTML = formattedText;
    
    // Handle rich data formatting
    if (data) {
      if (data.type === 'quick_replies' && data.replies) {
        const qrContainer = document.createElement('div');
        qrContainer.className = 'quick-replies';
        data.replies.forEach(reply => {
          const btn = document.createElement('button');
          btn.className = 'quick-reply-btn';
          btn.textContent = reply;
          btn.onclick = () => {
            inputField.value = reply;
            handleSend();
          };
          qrContainer.appendChild(btn);
        });
        div.appendChild(qrContainer);
      }
      
      if (data.type === 'component_list' && data.components) {
        data.components.forEach(c => {
          const card = document.createElement('div');
          card.className = 'chat-card';
          card.innerHTML = `
            <div class="chat-card-title">${escapeHtml(c.name)}</div>
            <div class="chat-card-price">₹${Number(c.price).toLocaleString()}</div>
          `;
          div.appendChild(card);
        });
      }

      if (data.type === 'build_recommendation' && data.components) {
        const wrapper = document.createElement('div');
        wrapper.style.marginTop = '8px';
        data.components.forEach(item => {
          const card = document.createElement('div');
          card.className = 'chat-card';
          card.innerHTML = `
            <div style="font-size: 0.7rem; color: #aaa; text-transform: uppercase;">${escapeHtml(item.cat)}</div>
            <div class="chat-card-title">Component ID: ${item.id}</div>
          `;
          wrapper.appendChild(card);
        });
        const total = document.createElement('div');
        total.innerHTML = `<br><strong>Total: ₹${Number(data.totalPrice).toLocaleString()}</strong>`;
        wrapper.appendChild(total);
        div.appendChild(wrapper);
      }
      
      if (data.type === 'user_builds' && data.builds) {
        data.builds.forEach(b => {
          const card = document.createElement('div');
          card.className = 'chat-card';
          card.innerHTML = `
            <div class="chat-card-title">${escapeHtml(b.name || 'Unnamed Build')}</div>
            <div class="chat-card-price">₹${Number(b.total_price).toLocaleString()}</div>
            <div style="font-size: 0.8rem; color: #aaa;">${b.purpose}</div>
          `;
          div.appendChild(card);
        });
      }
    }
    
    messageContainer.appendChild(div);
    if (save) saveHistory('bot', text, data);
    scrollToBottom();
  }

  function showTyping() {
    const div = document.createElement('div');
    div.className = 'chat-msg bot typing';
    div.id = 'chatbot-typing';
    div.innerHTML = `
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    `;
    messageContainer.appendChild(div);
    scrollToBottom();
  }

  function removeTyping() {
    const typingEl = document.getElementById('chatbot-typing');
    if (typingEl) typingEl.remove();
  }

  function scrollToBottom() {
    messageContainer.scrollTop = messageContainer.scrollHeight;
  }

  function escapeHtml(s){
    return String(s).replace(/[&<>"'`]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;','`':'&#96;'}[c]||c));
  }
})();
