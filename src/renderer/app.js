document.addEventListener('DOMContentLoaded', () => {
  // Extract query params for embedded VSCodium URL
  const params = new URLSearchParams(window.location.search);
  const vscodeUrl = params.get('vscodeUrl') || 'http://127.0.0.1:8080';

  // Elements
  const webview = document.getElementById('active-webview');
  const vscodeIframe = document.getElementById('vscodium-iframe');
  const urlInput = document.getElementById('url-input');
  const btnBack = document.getElementById('btn-back');
  const btnForward = document.getElementById('btn-forward');
  const btnReload = document.getElementById('btn-reload');
  const btnOpenDevTools = document.getElementById('btn-open-devtools');
  const btnToggleAi = document.getElementById('btn-toggle-ai');
  const btnCloseAi = document.getElementById('btn-close-ai');
  const aiSidePanel = document.getElementById('ai-side-panel');
  const btnSendPrompt = document.getElementById('btn-send-prompt');
  const aiPromptInput = document.getElementById('ai-prompt-input');
  const aiChatHistory = document.getElementById('ai-chat-history');

  // AI Modal Elements
  const btnOpenAiSettings = document.getElementById('btn-open-ai-settings');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const btnSaveAiSettings = document.getElementById('btn-save-ai-settings');
  const aiSettingsModal = document.getElementById('ai-settings-modal');
  const aiProviderSelect = document.getElementById('ai-provider-select');
  const activeProviderBadge = document.getElementById('active-provider-badge');

  // Inputs
  const inputOpenaiKey = document.getElementById('input-openai-key');
  const inputOpenaiBaseurl = document.getElementById('input-openai-baseurl');
  const inputOpenaiModel = document.getElementById('input-openai-model');
  const inputAnthropicKey = document.getElementById('input-anthropic-key');
  const inputAnthropicModel = document.getElementById('input-anthropic-model');
  const inputGeminiKey = document.getElementById('input-gemini-key');
  const inputGeminiModel = document.getElementById('input-gemini-model');
  const inputLocalBaseurl = document.getElementById('input-local-baseurl');
  const inputLocalModel = document.getElementById('input-local-model');

  // Google Sign-In Elements
  const btnGoogleSignin = document.getElementById('btn-google-signin');
  const btnGoogleLogout = document.getElementById('btn-google-logout');
  const googleUserProfile = document.getElementById('google-user-profile');
  const googleUserEmail = document.getElementById('google-user-email');
  const selectAntigravityModel = document.getElementById('select-antigravity-model');

  // Load VSCodium in Pane B
  vscodeIframe.src = vscodeUrl;

  // Sync AI Settings UI with saved config
  initAISettingsUI();

  // --- GOOGLE OAUTH AUTO-AUTH CONTROLLER ---
  if (btnGoogleSignin) {
    btnGoogleSignin.addEventListener('click', async () => {
      btnGoogleSignin.textContent = '⏳ Authenticating via Google...';
      try {
        const result = await window.broCodiumAPI.googleLogin();
        if (result.success) {
          window.broCodiumAI.saveConfig({
            provider: 'antigravity',
            googleUser: result
          });
          initAISettingsUI();
          appendChatMessage('BroCodium System', `Signed in with Google as <code>${result.user.email}</code>. Gemini & Antigravity AI connected!`, 'system');
        } else {
          btnGoogleSignin.innerHTML = '🌐 Sign in with Google for Gemini & Antigravity AI';
          alert(`Google Authentication failed: ${result.error}`);
        }
      } catch (err) {
        btnGoogleSignin.innerHTML = '🌐 Sign in with Google for Gemini & Antigravity AI';
        alert(`Authentication error: ${err.message}`);
      }
    });
  }

  if (btnGoogleLogout) {
    btnGoogleLogout.addEventListener('click', () => {
      window.broCodiumAI.saveConfig({
        googleUser: null
      });
      initAISettingsUI();
      appendChatMessage('BroCodium System', 'Google Account disconnected.', 'system');
    });
  }

  // --- BROWSER PANE CONTROL (PANE A) ---
  urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      let val = urlInput.value.trim();
      if (!val.startsWith('http://') && !val.startsWith('https://')) {
        val = 'http://' + val;
      }
      webview.src = val;
    }
  });

  btnBack.addEventListener('click', () => { if (webview.canGoBack()) webview.goBack(); });
  btnForward.addEventListener('click', () => { if (webview.canGoForward()) webview.goForward(); });
  btnReload.addEventListener('click', () => webview.reload());

  webview.addEventListener('did-finish-load', () => {
    urlInput.value = webview.getURL();
  });

  btnOpenDevTools.addEventListener('click', () => {
    if (webview.openDevTools) {
      webview.openDevTools({ mode: 'right' });
    }
  });

  // --- SPLIT-PANE RESIZING ENGINE ---
  setupSplitResizers();

  // --- AI SIDE PANEL & MODAL CONTROLS ---
  btnToggleAi.addEventListener('click', () => {
    aiSidePanel.style.display = (aiSidePanel.style.display === 'none') ? 'flex' : 'none';
  });

  btnCloseAi.addEventListener('click', () => {
    aiSidePanel.style.display = 'none';
  });

  btnOpenAiSettings.addEventListener('click', () => {
    aiSettingsModal.style.display = 'flex';
  });

  btnCloseModal.addEventListener('click', () => {
    aiSettingsModal.style.display = 'none';
  });

  aiProviderSelect.addEventListener('change', (e) => {
    switchProviderFields(e.target.value);
  });

  btnSaveAiSettings.addEventListener('click', () => {
    const provider = aiProviderSelect.value;
    const newConfig = {
      provider,
      openaiApiKey: inputOpenaiKey.value.trim(),
      openaiBaseUrl: inputOpenaiBaseurl.value.trim(),
      openaiModel: inputOpenaiModel.value.trim(),

      anthropicApiKey: inputAnthropicKey.value.trim(),
      anthropicModel: inputAnthropicModel.value.trim(),

      geminiApiKey: inputGeminiKey.value.trim(),
      geminiModel: inputGeminiModel.value.trim(),

      antigravityModel: selectAntigravityModel ? selectAntigravityModel.value : 'antigravity-gemini-3.6-pro',

      localBaseUrl: inputLocalBaseurl.value.trim(),
      localModel: inputLocalModel.value.trim()
    };

    window.broCodiumAI.saveConfig(newConfig);
    updateProviderBadge();
    aiSettingsModal.style.display = 'none';
    appendChatMessage('BroCodium System', `Switched active AI Provider to <code>${provider.toUpperCase()}</code>. Ready!`, 'system');
  });

  btnSendPrompt.addEventListener('click', () => handleAISendPrompt());
  aiPromptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      handleAISendPrompt();
    }
  });

  async function handleAISendPrompt() {
    const prompt = aiPromptInput.value.trim();
    if (!prompt) return;

    appendChatMessage('User', prompt, 'user');
    aiPromptInput.value = '';

    const providerName = window.broCodiumAI.config.provider.toUpperCase();
    const thinkingMsg = appendChatMessage('BroCodium AI', `Connecting to ${providerName} & inspecting DOM...`, 'system');

    try {
      let domContext = null;
      if (window.broCodiumAPI) {
        domContext = await window.broCodiumAPI.getDOMContext(webview.getWebContentsId?.());
      }

      const aiResponse = await window.broCodiumAI.generateCompletion({
        prompt,
        domContext,
        codeContext: `Active Workspace Folder: ${vscodeUrl}`
      });

      thinkingMsg.remove();
      appendChatMessage('BroCodium AI', formatMarkdown(aiResponse), 'ai');

    } catch (err) {
      thinkingMsg.remove();
      appendChatMessage('BroCodium AI', `<strong>Error:</strong> ${err.message}<br/><em>Check your Google login or API key settings in ⚙️ Keys.</em>`, 'system');
    }
  }

  function initAISettingsUI() {
    const cfg = window.broCodiumAI.config;
    aiProviderSelect.value = cfg.provider || 'antigravity';

    inputOpenaiKey.value = cfg.openaiApiKey || '';
    inputOpenaiBaseurl.value = cfg.openaiBaseUrl || 'https://api.openai.com/v1';
    inputOpenaiModel.value = cfg.openaiModel || 'gpt-4o';

    inputAnthropicKey.value = cfg.anthropicApiKey || '';
    inputAnthropicModel.value = cfg.anthropicModel || 'claude-3-5-sonnet-20240620';

    inputGeminiKey.value = cfg.geminiApiKey || '';
    inputGeminiModel.value = cfg.geminiModel || 'gemini-1.5-pro';

    if (selectAntigravityModel) selectAntigravityModel.value = cfg.antigravityModel || 'antigravity-gemini-3.6-pro';

    inputLocalBaseurl.value = cfg.localBaseUrl || 'http://localhost:11434/v1';
    inputLocalModel.value = cfg.localModel || 'llama3';

    // Google User Profile Status
    if (cfg.googleUser) {
      if (btnGoogleSignin) btnGoogleSignin.style.display = 'none';
      if (googleUserProfile) {
        googleUserProfile.style.display = 'flex';
        googleUserEmail.textContent = cfg.googleUser.user?.email || 'developer@antigravity.ai';
      }
    } else {
      if (btnGoogleSignin) {
        btnGoogleSignin.style.display = 'flex';
        btnGoogleSignin.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg> Sign in with Google for Gemini & Antigravity AI`;
      }
      if (googleUserProfile) googleUserProfile.style.display = 'none';
    }

    switchProviderFields(cfg.provider || 'antigravity');
    updateProviderBadge();
  }

  function switchProviderFields(provider) {
    document.querySelectorAll('.provider-fields').forEach(el => el.style.display = 'none');
    const target = document.getElementById(`provider-fields-${provider}`);
    if (target) target.style.display = 'block';
  }

  function updateProviderBadge() {
    const cfg = window.broCodiumAI.config;
    const provider = cfg.provider || 'antigravity';
    let modelName = '';

    if (provider === 'antigravity') modelName = cfg.antigravityModel || 'gemini-3.6-pro';
    else if (provider === 'openai') modelName = cfg.openaiModel || 'gpt-4o';
    else if (provider === 'anthropic') modelName = cfg.anthropicModel || 'claude-3.5';
    else if (provider === 'gemini') modelName = cfg.geminiModel || 'gemini-1.5';
    else if (provider === 'local') modelName = cfg.localModel || 'local-ai';

    activeProviderBadge.textContent = `${provider.toUpperCase()} (${modelName})`;
  }

  function appendChatMessage(sender, text, type) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `ai-message ${type}`;
    msgDiv.innerHTML = `
      <div class="avatar">${type === 'user' ? '👤' : type === 'ai' ? '✨' : '⚡'}</div>
      <div class="message-content">
        <strong>${sender}</strong>
        <div>${text}</div>
      </div>
    `;
    aiChatHistory.appendChild(msgDiv);
    aiChatHistory.scrollTop = aiChatHistory.scrollHeight;
    return msgDiv;
  }

  function formatMarkdown(str) {
    return str
      .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\n/g, '<br/>');
  }

  function setupSplitResizers() {
    const resizer1 = document.getElementById('resizer-1');
    const resizer2 = document.getElementById('resizer-2');
    const paneA = document.getElementById('pane-a');
    const aiPanel = document.getElementById('ai-side-panel');

    let isDragging1 = false;
    let isDragging2 = false;

    resizer1.addEventListener('mousedown', () => isDragging1 = true);
    resizer2.addEventListener('mousedown', () => isDragging2 = true);

    document.addEventListener('mousemove', (e) => {
      if (isDragging1) {
        paneA.style.flex = `0 0 ${e.clientX}px`;
      }
      if (isDragging2) {
        const containerWidth = document.getElementById('workspace-splitter').offsetWidth;
        aiPanel.style.flex = `0 0 ${containerWidth - e.clientX}px`;
      }
    });

    document.addEventListener('mouseup', () => {
      isDragging1 = false;
      isDragging2 = false;
    });
  }
});
