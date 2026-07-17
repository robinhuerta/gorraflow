// GorraFlow - Core Application Logic (Vanilla JS ES6)
// Now with Socket.io real-time WhatsApp integration

// Global State
let chats = [...initialChats];
let orders = [...initialOrders];
let batches = [...initialBatches];
let activeChatId = null;
let currentAnalyzingMsgId = null;
let socket = null;

// Application Initialization
document.addEventListener("DOMContentLoaded", () => {
    initNavigation();
    loadDemoChats();
    renderPendingOrders();
    renderKanbanBoard();
    updateDashboardMetrics();
    updatePendingBatchCount();

    // Initialize Socket.io connection to the backend
    initSocketConnection();
});

// ----------------------------------------------------
// SOCKET.IO REAL-TIME WHATSAPP CONNECTION
// ----------------------------------------------------
function initSocketConnection() {
    try {
        socket = io();

        // WhatsApp QR Code received - render it in the dashboard widget
        socket.on('wa-qr', (qrData) => {
            const qrImg = document.getElementById('qr-img');
            const placeholder = document.getElementById('qr-placeholder');
            const statusText = document.getElementById('wa-qr-status');

            if (qrImg) {
                qrImg.src = 'https://api.qrserver.com/v1/create-qr-code/?data=' + encodeURIComponent(qrData) + '&size=200x200&margin=4';
                qrImg.style.display = 'block';
                placeholder.style.display = 'none';
            }

            statusText.textContent = '📱 Escanea el QR con tu celular para vincular WhatsApp';
            statusText.style.color = 'var(--accent-warning)';
            updateHeaderStatus('waiting-qr', 'Escanea el QR...');
        });

        // WhatsApp status changes
        socket.on('wa-status', (data) => {
            const statusText = document.getElementById('wa-qr-status');
            const qrSection = document.getElementById('wa-qr-section');

            if (data.status === 'ready') {
                // WhatsApp connected! Hide QR and show success
                statusText.textContent = '✅ WhatsApp vinculado correctamente';
                statusText.style.color = 'var(--accent-success)';
                updateHeaderStatus('ready', 'WhatsApp Conectado');

                // Collapse QR section after connection
                setTimeout(() => {
                    if (qrSection) qrSection.style.display = 'none';
                }, 2000);

                showToast('🟢 WhatsApp conectado. Los mensajes llegarán en tiempo real.');
            } else if (data.status === 'authenticated') {
                statusText.textContent = '🔐 Autenticando sesión...';
                statusText.style.color = 'var(--accent-primary)';
            } else if (data.status === 'disconnected') {
                statusText.textContent = '🔴 WhatsApp desconectado. Reinicia el servidor.';
                statusText.style.color = 'var(--accent-danger)';
                updateHeaderStatus('disconnected', 'WhatsApp Desconectado');
                if (qrSection) qrSection.style.display = 'flex';
            }
        });

        // Load existing chats from the server (accumulated while frontend was closed)
        socket.on('load-chats', (serverChats) => {
            if (serverChats && serverChats.length > 0) {
                // Merge server chats into the local state
                serverChats.forEach(serverChat => {
                    const existing = chats.find(c => c.id === serverChat.id);
                    if (existing) {
                        // Merge new messages
                        serverChat.messages.forEach(msg => {
                            if (!existing.messages.find(m => m.id === msg.id)) {
                                existing.messages.push(msg);
                            }
                        });
                        existing.unreadCount += serverChat.unreadCount;
                    } else {
                        chats.push(serverChat);
                    }
                });
                loadDemoChats();
                showToast(`📥 ${serverChats.length} conversaciones cargadas del servidor`);
            }
        });

        // New real-time message from WhatsApp
        socket.on('new-message', (data) => {
            const { chatId, chat: serverChat, message } = data;

            // Find or create the chat in local state
            let localChat = chats.find(c => c.id === chatId);
            if (!localChat) {
                // New contact never seen before
                localChat = {
                    id: chatId,
                    clientName: serverChat.clientName,
                    avatar: serverChat.avatar,
                    phone: serverChat.phone,
                    status: 'online',
                    unreadCount: 0,
                    messages: []
                };
                chats.push(localChat);
            }

            // Add the message
            localChat.messages.push(message);
            localChat.unreadCount++;

            // Refresh chat list
            loadDemoChats();

            // If this chat is active, re-render messages
            if (activeChatId === chatId) {
                selectChat(chatId);
            }

            // Update dashboard metrics
            updateDashboardMetrics();
            updatePendingBatchCount();

            // Show notification
            const typeIcon = message.type === 'media' ? '📷' : '💬';
            showToast(`${typeIcon} Nuevo mensaje de ${serverChat.clientName}`);
        });

        // Message sent confirmation
        socket.on('message-sent', (data) => {
            const { chatId, message } = data;
            const localChat = chats.find(c => c.id === chatId);
            if (localChat) {
                // Check if already added to avoid duplication
                if (!localChat.messages.find(m => m.id === message.id)) {
                    localChat.messages.push(message);
                }
                if (activeChatId === chatId) {
                    selectChat(chatId);
                }
            }
        });

        console.log('🔌 Socket.io conectado al servidor GorraFlow');

    } catch (err) {
        console.warn('Socket.io no disponible. Funcionando en modo simulación.', err);
        updateHeaderStatus('offline', 'Modo Demo (sin servidor)');
    }
}

function updateHeaderStatus(status, text) {
    const indicator = document.getElementById('wa-indicator');
    const label = document.getElementById('header-connection-status');
    const pill = document.getElementById('wa-status-pill');

    if (label) label.textContent = text;

    if (indicator) {
        if (status === 'ready') {
            indicator.style.background = 'var(--accent-success)';
            indicator.style.boxShadow = '0 0 8px var(--accent-success)';
            if (pill) pill.classList.remove('warning');
        } else if (status === 'waiting-qr') {
            indicator.style.background = 'var(--accent-warning)';
            indicator.style.boxShadow = '0 0 8px var(--accent-warning)';
            if (pill) pill.classList.add('warning');
        } else {
            indicator.style.background = 'var(--accent-danger)';
            indicator.style.boxShadow = '0 0 8px var(--accent-danger)';
            if (pill) pill.classList.add('warning');
        }
    }
}

// Send a real message to the active chat via the server
function sendRealMessage() {
    const input = document.getElementById('whatsapp-input-sim');
    const message = input.value.trim();
    if (!message || !activeChatId) return;

    // Send via API to the server
    fetch('/api/send-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chatId: activeChatId, message: message })
    })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                // Add message locally for instant feedback
                const localChat = chats.find(c => c.id === activeChatId);
                if (localChat && !localChat.messages.find(m => m.id === data.message.id)) {
                    localChat.messages.push(data.message);
                    selectChat(activeChatId);
                }
                input.value = '';
            } else {
                showToast(`❌ Error: ${data.error || 'No se pudo enviar'}`);
            }
        })
        .catch(err => {
            // Fallback: add as local-only message for demo mode
            const localChat = chats.find(c => c.id === activeChatId);
            if (localChat) {
                localChat.messages.push({
                    id: `msg-${Date.now()}`,
                    sender: 'me',
                    type: 'text',
                    text: message,
                    time: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
                });
                selectChat(activeChatId);
            }
            input.value = '';
        });
}

// Allow Enter key to send messages
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && document.activeElement.id === 'whatsapp-input-sim') {
        e.preventDefault();
        sendRealMessage();
    }
});


// ----------------------------------------------------
// NAVIGATION SYSTEM
// ----------------------------------------------------
function initNavigation() {
    const navItems = document.querySelectorAll(".nav-menu .nav-item");
    const views = document.querySelectorAll(".view-container");
    const topbarTitle = document.getElementById("topbar-title");

    navItems.forEach(item => {
        item.addEventListener("click", () => {
            const targetView = item.getAttribute("data-view");

            // Update sidebar nav state
            navItems.forEach(i => i.classList.remove("active"));
            item.classList.add("active");

            // Toggle view Visibility
            views.forEach(v => {
                v.classList.remove("active");
                if (v.id === `view-${targetView}`) {
                    v.classList.add("active");
                }
            });

            // Update topbar title header text
            let title = "Dashboard Operativo";
            if (targetView === "inbox") title = "Bandeja de Entrada - WhatsApp";
            if (targetView === "batching") title = "Creador de Lotes de Producción";
            if (targetView === "production") title = "Monitoreo del Taller (Kanban)";
            topbarTitle.textContent = title;

            // Re-trigger layout renders when views change
            if (targetView === "dashboard") {
                updateDashboardMetrics();
            } else if (targetView === "batching") {
                renderPendingOrders();
            } else if (targetView === "production") {
                renderKanbanBoard();
            }
        });
    });
}

// ----------------------------------------------------
// WHATSAPP SIMULATOR & ANALYZER INBOX
// ----------------------------------------------------
function loadDemoChats() {
    const chatListTarget = document.getElementById("chats-list-target");
    chatListTarget.innerHTML = "";

    chats.forEach((chat, index) => {
        // Determine last message snippet
        const lastMsg = chat.messages[chat.messages.length - 1];
        let previewText = "";
        if (lastMsg.type === "text") {
            previewText = lastMsg.text;
        } else if (lastMsg.type === "media") {
            previewText = `📷 Foto de referencia`;
        }

        // Unread count badge block HTML
        const badgeHTML = chat.unreadCount > 0
            ? `<span class="unread-badge">${chat.unreadCount}</span>`
            : "";

        const chatItem = document.createElement("div");
        chatItem.className = `chat-item ${activeChatId === chat.id ? 'active' : ''}`;
        chatItem.dataset.id = chat.id;
        chatItem.innerHTML = `
      <div class="chat-avatar">
        <div class="mock-avatar" style="background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))">${chat.avatar}</div>
        ${badgeHTML}
      </div>
      <div class="chat-detail">
        <div class="chat-meta">
          <span class="chat-name">${chat.clientName}</span>
          <span class="chat-time">${lastMsg.time}</span>
        </div>
        <div class="chat-preview">
          ${lastMsg.type === 'media' ? '<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2 2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>' : ''}
          <span>${previewText}</span>
        </div>
      </div>
    `;

        chatItem.addEventListener("click", () => selectChat(chat.id));
        chatListTarget.appendChild(chatItem);
    });

    updateGlobalUnreadBadge();
}

function updateGlobalUnreadBadge() {
    const sumUnread = chats.reduce((acc, chat) => acc + chat.unreadCount, 0);
    const badgeEl = document.getElementById("sidebar-inbox-badge");
    if (sumUnread > 0) {
        badgeEl.textContent = sumUnread;
        badgeEl.style.display = "flex";
    } else {
        badgeEl.style.display = "none";
    }
}

function selectChat(chatId) {
    activeChatId = chatId;

    // Highlight active
    document.querySelectorAll(".chat-item").forEach(item => {
        item.classList.remove("active");
        if (item.dataset.id === chatId) {
            item.classList.add("active");
        }
    });

    const chat = chats.find(c => c.id === chatId);
    if (!chat) return;

    // Clear unread
    chat.unreadCount = 0;
    loadDemoChats(); // Redraw menu badges

    // Load conversation head
    const chatNameEl = document.getElementById("active-chat-name");
    const chatStatusEl = document.getElementById("active-chat-status");
    const restartBtn = document.getElementById("active-chat-act-btn");

    chatNameEl.textContent = chat.clientName;
    chatStatusEl.textContent = chat.status === "online" ? "En línea" : "Desconectado";
    restartBtn.style.display = "inline-block";

    // Render messages
    const msgArea = document.getElementById("active-chat-messages");
    msgArea.innerHTML = "";

    chat.messages.forEach(msg => {
        const bubble = document.createElement("div");
        bubble.className = `bubble ${msg.sender === 'client' ? 'incoming' : 'outgoing'}`;

        if (msg.type === "text") {
            bubble.innerHTML = `
        <p>${msg.text}</p>
        <span class="time">${msg.time}</span>
      `;
        } else if (msg.type === "media") {
            const isAlreadyAnalyzed = orders.some(o => o.id === `MSG-${msg.id}`);

            const overlayText = isAlreadyAnalyzed
                ? `<button class="overlay-btn" style="background:var(--accent-success)" disabled>Analizado ✓</button>`
                : `<button class="overlay-btn" onclick="openAnalyzer('${chat.id}', '${msg.id}')">
             <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="16"></line><line x1="8" y1="12" x2="16" y2="12"></line></svg>
             Analizar Gorra
           </button>`;

            bubble.innerHTML = `
        <div class="bubble-media">
          <img src="${msg.mediaUrl}" alt="Cap Request" onerror="this.src='https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=400&q=80'">
          <div class="media-interactive-overlay">
            ${overlayText}
          </div>
        </div>
        <p class="media-caption">${msg.caption}</p>
        <span class="time">${msg.time}</span>
      `;
        }
        msgArea.appendChild(bubble);
    });

    // Scroll to bottom
    msgArea.scrollTop = msgArea.scrollHeight;
}

// ----------------------------------------------------
// CAP SPECIFICATION ANALYZER
// ----------------------------------------------------
function openAnalyzer(chatId, msgId) {
    currentAnalyzingMsgId = msgId;
    const chat = chats.find(c => c.id === chatId);
    const msg = chat.messages.find(m => m.id === msgId);
    const specs = msg.suggestedSpecs;

    // Open overlay
    openModal('analyzer-modal');

    // Reset loader & show scanning holographic line
    const loader = document.getElementById("analyzer-analyzing-loader");
    const container = document.getElementById("analyzer-preview-container");
    const imgEl = document.getElementById("analyzer-preview-img");
    const scanner = document.getElementById("analyzer-scanner-overlay");
    const pill = document.getElementById("analyzer-suggestions");

    loader.style.display = "flex";
    container.style.opacity = "0.2";
    scanner.style.display = "none";
    pill.style.display = "none";
    imgEl.src = msg.mediaUrl;

    // Simulate AI extraction loading sequence
    setTimeout(() => {
        loader.style.display = "none";
        container.style.opacity = "1";
        scanner.style.display = "block";

        // Auto populate form specs
        document.getElementById("analyzer-client").value = chat.clientName;
        document.getElementById("analyzer-quantity").value = specs.quantity;
        document.getElementById("analyzer-model").value = specs.model;
        document.getElementById("analyzer-fabric-type").value = specs.fabricType;

        // Set colors
        document.getElementById("color-copa").value = specs.colors.copa;
        document.getElementById("color-copa-hex").value = specs.colors.copa;

        document.getElementById("color-visera-sup").value = specs.colors.viseraSup;
        document.getElementById("color-visera-sup-hex").value = specs.colors.viseraSup;

        document.getElementById("color-visera-inf").value = specs.colors.viseraInf;
        document.getElementById("color-visera-inf-hex").value = specs.colors.viseraInf;

        document.getElementById("color-boton").value = specs.colors.boton;
        document.getElementById("color-boton-hex").value = specs.colors.boton;

        document.getElementById("color-ojales").value = specs.colors.ojales;
        document.getElementById("color-ojales-hex").value = specs.colors.ojales;

        // Embroidery checkboxes
        document.getElementById("emb-frontal").checked = specs.embroidery.frontal;
        document.getElementById("emb-izquierdo").checked = specs.embroidery.izquierdo;
        document.getElementById("emb-derecho").checked = specs.embroidery.derecho;
        document.getElementById("emb-posterior").checked = specs.embroidery.posterior;

        updateModelSpecs(); // refresh accessory label string description

        setTimeout(() => {
            scanner.style.display = "none";
            pill.style.display = "flex";
            showToast("📷 Sugerencias de colores y apliques extraídas con éxito");
        }, 1200);

    }, 1000);
}

function updateModelSpecs() {
    const model = document.getElementById("analyzer-model").value;
    const specText = document.getElementById("analyzer-model-hardware-spec");
    if (model === "Plano") {
        specText.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle><path d="M12 17V12M12 8h.01"></path></svg>
      <div>Tiene regulador de plástico broche (Modelo Snapback Plana).</div>
    `;
    } else {
        specText.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"></circle><path d="M12 17V12M12 8h.01"></path></svg>
      <div>Curvo de lona activa. Lleva correa con hebilla de cierre metálico.</div>
    `;
    }
}

function syncColorInputText(part) {
    const colorVal = document.getElementById(`color-${part}`).value;
    document.getElementById(`color-${part}-hex`).value = colorVal;
}

// Bind save analyzer configurations
document.getElementById("btn-save-analysis").addEventListener("click", () => {
    if (!currentAnalyzingMsgId) return;

    const clientName = document.getElementById("analyzer-client").value;
    const quantity = parseInt(document.getElementById("analyzer-quantity").value) || 50;
    const model = document.getElementById("analyzer-model").value;
    const fabricType = document.getElementById("analyzer-fabric-type").value;

    const colors = {
        copa: document.getElementById("color-copa").value,
        viseraSup: document.getElementById("color-visera-sup").value,
        viseraInf: document.getElementById("color-visera-inf").value,
        boton: document.getElementById("color-boton").value,
        ojales: document.getElementById("color-ojales").value
    };

    const embroidery = {
        frontal: document.getElementById("emb-frontal").checked,
        izquierdo: document.getElementById("emb-izquierdo").checked,
        derecho: document.getElementById("emb-derecho").checked,
        posterior: document.getElementById("emb-posterior").checked
    };

    const newOrderId = `PED-${Date.now().toString().slice(-4)}`;

    const newOrder = {
        id: newOrderId,
        client: clientName,
        model: model,
        fabricType: fabricType,
        colors: colors,
        embroidery: embroidery,
        quantity: quantity,
        status: "pendiente",
        loteId: null
    };

    // Push to Global Order pool
    orders.push(newOrder);

    // Locate message and flag as analysed
    chats.forEach(chat => {
        const msg = chat.messages.find(m => m.id === currentAnalyzingMsgId);
        if (msg) msg.analysed = true;
    });

    closeModal('analyzer-modal');
    showToast(`✅ Pedido ${newOrderId} creado y en cola de lotes`);

    // Refresh views
    selectChat(activeChatId);
    renderPendingOrders();
    updateDashboardMetrics();
    updatePendingBatchCount();
});

// ----------------------------------------------------
// BATCHES CREATOR (Lotes 300 to 400 Caps)
// ----------------------------------------------------
function renderPendingOrders() {
    const tbody = document.getElementById("batching-pending-tbody");
    tbody.innerHTML = "";

    const pending = orders.filter(o => o.status === "pendiente");

    if (pending.length === 0) {
        tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--text-muted); padding: 24px;">No hay pedidos analizados pendientes de lote. Analiza más fotos de WhatsApp.</td>
      </tr>
    `;
        updateBatchCreationIndicators();
        return;
    }

    pending.forEach(order => {
        // Generate simple badge layout for color configs
        const badgeColors = `
      <div style="display:flex; gap:4px; align-items:center;">
        <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${order.colors.copa}; border:1px solid #ffffffaa;" title="Copa: ${order.colors.copa}"></span>
        <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${order.colors.viseraSup}; border:1px solid #ffffffaa;" title="Visera: ${order.colors.viseraSup}"></span>
        <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${order.colors.boton}; border:1px solid #ffffffaa;" title="Botón: ${order.colors.boton}"></span>
      </div>
    `;

        // Generate emb list
        const embs = [];
        if (order.embroidery.frontal) embs.push("Frontal");
        if (order.embroidery.izquierdo) embs.push("Lateral Izq");
        if (order.embroidery.derecho) embs.push("Lateral Der");
        if (order.embroidery.posterior) embs.push("Posterior");
        const embText = embs.length > 0 ? embs.join(", ") : "Ninguno";

        const tr = document.createElement("tr");
        tr.id = `tr-pending-${order.id}`;
        tr.innerHTML = `
      <td class="checkbox-cell">
        <input type="checkbox" class="custom-checkbox order-select-chk" data-id="${order.id}" onchange="updateBatchCreationIndicators()">
      </td>
      <td><strong>${order.id}</strong></td>
      <td>${order.client}</td>
      <td><span class="badge ${order.model === 'Plano' ? 'badge-blue' : 'badge-purple'}">${order.model}</span></td>
      <td>${badgeColors}</td>
      <td><span style="font-size:0.75rem; color:var(--text-muted);">${embText}</span></td>
      <td><strong>${order.quantity} pzas</strong></td>
      <td><span class="badge badge-gray" style="font-size:10px;">En Stock</span></td>
    `;

        tbody.appendChild(tr);
    });

    updateBatchCreationIndicators();
}

function updateBatchCreationIndicators() {
    const checkboxes = document.querySelectorAll(".order-select-chk:checked");
    const countSpan = document.getElementById("batch-sel-count");
    const qSumSpan = document.getElementById("batch-cap-sum");
    const efficiencySpan = document.getElementById("batch-target-efficiency");
    const createBtn = document.getElementById("btn-create-batch");

    const totalPending = orders.filter(o => o.status === "pendiente").length;

    let selectedCount = checkboxes.length;
    let capSum = 0;

    checkboxes.forEach(chk => {
        const orderId = chk.getAttribute("data-id");
        const order = orders.find(o => o.id === orderId);
        if (order) capSum += order.quantity;
    });

    countSpan.textContent = `${selectedCount} / ${totalPending}`;
    qSumSpan.textContent = `${capSum} pzas`;

    // Target: 300 to 400 caps
    let efficiency = 0;
    if (capSum > 0) {
        if (capSum >= 300 && capSum <= 400) {
            efficiency = 100;
            efficiencySpan.style.color = "var(--accent-success)";
        } else if (capSum < 300) {
            efficiency = Math.round((capSum / 300) * 100);
            efficiencySpan.style.color = "var(--accent-warning)";
        } else {
            // Over limit
            efficiency = Math.max(0, 100 - Math.round(((capSum - 400) / 200) * 100));
            efficiencySpan.style.color = "var(--accent-danger)";
        }
    } else {
        efficiencySpan.style.color = "var(--text-muted)";
    }
    efficiencySpan.textContent = `${efficiency}%`;

    // Enable button if there is enough elements
    if (capSum >= 150) { // allow small flexibility but ideally 300-400
        createBtn.removeAttribute("disabled");
    } else {
        createBtn.setAttribute("disabled", "true");
    }
}

function selectAllCheckbox(val) {
    document.querySelectorAll(".order-select-chk").forEach(chk => {
        chk.checked = val;
    });
    updateBatchCreationIndicators();
}

function autoGroupPending() {
    // Simple smart script categorizing: Group orders having the same model and same fabric color
    showToast("🔍 Agrupando inteligentemente por color de copa y modelo...");

    const checkboxes = document.querySelectorAll(".order-select-chk");
    if (checkboxes.length === 0) return;

    // Find the color that dominates or group by first checkboxes
    let selectedBucketModel = null;
    let selectedBucketColor = null;

    const pending = orders.filter(o => o.status === "pendiente");
    if (pending.length === 0) return;

    // Pick the first item to group related
    const baseOrder = pending[0];
    selectedBucketModel = baseOrder.model;
    selectedBucketColor = baseOrder.colors.copa;

    let currentSum = 0;
    document.querySelectorAll(".order-select-chk").forEach(chk => {
        const orderId = chk.getAttribute("data-id");
        const order = orders.find(o => o.id === orderId);

        // Select if matches color/model and we aren't overflowing 400
        if (order && order.model === selectedBucketModel && currentSum + order.quantity <= 420) {
            chk.checked = true;
            currentSum += order.quantity;
        } else {
            chk.checked = false;
        }
    });

    updateBatchCreationIndicators();
    showToast(`💡 Agrupados ${currentSum} gorras del modelo ${selectedBucketModel}`);
}

// Bind Batch creation
document.getElementById("btn-create-batch").addEventListener("click", () => {
    const checkboxes = document.querySelectorAll(".order-select-chk:checked");
    if (checkboxes.length === 0) return;

    const selectedOrderIds = [];
    let capSum = 0;
    let mainModel = "";
    let baseColor = "";
    let colorArr = [];
    let fabricType = "Dril Algodón";

    checkboxes.forEach((chk, idx) => {
        const orderId = chk.getAttribute("data-id");
        selectedOrderIds.push(orderId);

        const order = orders.find(o => o.id === orderId);
        if (order) {
            capSum += order.quantity;
            if (idx === 0) {
                mainModel = order.model;
                baseColor = order.colors.copa;
                fabricType = order.fabricType;
            }
            colorArr.push(order.colors.copa);
        }
    });

    const newBatchId = `LOTE-${100 + batches.length + 1}`;
    const priority = document.getElementById("batch-priority").value;

    // Update selected orders status
    orders.forEach(o => {
        if (selectedOrderIds.includes(o.id)) {
            o.status = "agrupado";
            o.loteId = newBatchId;
        }
    });

    // Calculate procurement details
    const fabricMetersNeeded = Math.ceil(capSum * 0.155); // 0.155 meters per cap average
    const closureType = mainModel === "Plano" ? `Reguladores de Plástico Broche (${capSum} pzas)` : `Correas Ajustables y Hebillas Metálicas (${capSum} pzas)`;

    const newBatch = {
        id: newBatchId,
        model: mainModel,
        mainColor: baseColor,
        colorsText: `Tela ${fabricType}, Copa principal: ${baseColor}`,
        quantity: capSum,
        startDate: getTodayDateString(),
        status: "espera",
        priority: priority,
        ordersInside: selectedOrderIds,
        hardware: closureType,
        fabricsNeeded: [
            { name: `${fabricType} principal (${baseColor})`, value: `${fabricMetersNeeded} mts` },
            { name: `Refuerzo de Visera Interna Plástica`, value: `${capSum} pzas` },
            { name: `Hilo para costura tono ${baseColor}`, value: `${Math.ceil(capSum / 100)} conos` }
        ],
        embroideryLocations: "Revisar Ficha Adjunta de Pedidos Internos"
    };

    batches.push(newBatch);

    renderPendingOrders();
    updateDashboardMetrics();
    updatePendingBatchCount();

    showToast(`🚀 ${newBatchId} creado para producción con ${capSum} piezas.`);
});

// ----------------------------------------------------
// KANBAN PRODUCTION MONITOR
// ----------------------------------------------------
function renderKanbanBoard() {
    const stages = ["espera", "corte", "bordado", "costura", "terminado"];

    stages.forEach(stage => {
        const colNode = document.getElementById(`kanban-cards-${stage}`);
        const badgeNode = document.getElementById(`badge-count-${stage}`);
        colNode.innerHTML = "";

        const stageBatches = batches.filter(b => b.status === stage);
        badgeNode.textContent = stageBatches.length;

        if (stageBatches.length === 0) {
            colNode.innerHTML = `
        <div style="text-align:center; padding: 20px; font-size: 0.75rem; color: var(--text-muted); border: 1px dashed var(--border-light); border-radius: 8px;">
          Vacío
        </div>
      `;
            return;
        }

        stageBatches.forEach(batch => {
            const card = document.createElement("div");
            card.className = "production-card";
            card.draggable = true;
            card.setAttribute("ondragstart", `dragCard(event, '${batch.id}')`);

            const priorityText = batch.priority.toUpperCase();

            card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span class="card-tag ${batch.priority}">${priorityText}</span>
          <span style="font-size:0.75rem; color:var(--text-muted); font-weight:600;">${batch.id}</span>
        </div>
        <h5>${batch.model} - ${batch.quantity} pzas</h5>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="display:inline-block; width:12px; height:12px; border-radius:50%; background:${batch.mainColor}; border:1px solid #ffffff88;"></span>
          <span style="font-size:0.72rem; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${batch.colorsText}</span>
        </div>
        <div class="card-metrics">
          <span>Insumos: <strong>Listo</strong></span>
          <span>Modelo: <strong>${batch.model}</strong></span>
        </div>
        
        <div class="card-actions">
          <button class="btn-card" onclick="openRecipeModal('${batch.id}')">Ver Ficha</button>
          ${stage !== 'terminado' ? `<button class="btn-card" style="color:var(--accent-primary)" onclick="moveBatchStage('${batch.id}', true)">Avanzar →</button>` : ''}
          ${stage !== 'espera' ? `<button class="btn-card" onclick="moveBatchStage('${batch.id}', false)">← Regresar</button>` : ''}
        </div>
      `;
            colNode.appendChild(card);
        });
    });
}

function allowDrop(event) {
    event.preventDefault();
}

function dragCard(event, batchId) {
    event.dataTransfer.setData("text/plain", batchId);
}

function dropCard(event, targetStage) {
    event.preventDefault();
    const batchId = event.dataTransfer.getData("text/plain");
    const batch = batches.find(b => b.id === batchId);
    if (batch) {
        const oldStatus = batch.status;
        batch.status = targetStage;
        renderKanbanBoard();
        updateDashboardMetrics();
        showToast(`🔄 Lote ${batch.id} movido a ${targetStage.toUpperCase()}`);
    }
}

function moveBatchStage(batchId, advanceDirection) {
    const batch = batches.find(b => b.id === batchId);
    if (!batch) return;

    const stages = ["espera", "corte", "bordado", "costura", "terminado"];
    const currentIndex = stages.indexOf(batch.status);

    if (advanceDirection && currentIndex < stages.length - 1) {
        batch.status = stages[currentIndex + 1];
    } else if (!advanceDirection && currentIndex > 0) {
        batch.status = stages[currentIndex - 1];
    }

    renderKanbanBoard();
    updateDashboardMetrics();

    if (batch.status === "terminado") {
        showToast(`🎉 ¡Lote ${batch.id} completado para entrega!`);
    }
}

// ----------------------------------------------------
// PROCUREMENT / RECIPE DETAILS DIALOG
// ----------------------------------------------------
let currentRecipeBatchId = null;

function openRecipeModal(batchId) {
    currentRecipeBatchId = batchId;
    const batch = batches.find(b => b.id === batchId);
    if (!batch) return;

    document.getElementById("recipe-modal-batch-code").textContent = batch.id;
    document.getElementById("recipe-modal-meta").textContent = `${batch.model} - ${batch.quantity} piezas. Creado el ${batch.startDate}`;

    // Render fabrics list
    const fabricsTarget = document.getElementById("recipe-fabrics-list");
    fabricsTarget.innerHTML = "";
    batch.fabricsNeeded.forEach(f => {
        fabricsTarget.innerHTML += `
      <div class="procurement-list-item">
        <span>${f.name}</span>
        <strong>${f.value}</strong>
      </div>
    `;
    });

    // Render hardware closures
    const hardwareTarget = document.getElementById("recipe-hardware-list");
    hardwareTarget.innerHTML = `
    <div class="procurement-list-item">
      <span>Tipo Ajustador trasero</span>
      <strong>${batch.model === 'Plano' ? 'Regulador plástico broche' : 'Correa ajustable con hebilla metálica'}</strong>
    </div>
    <div class="procurement-list-item">
      <span>Hardware requerido total</span>
      <strong>${batch.quantity} unidades</strong>
    </div>
  `;

    // Render embroideries required
    const embTarget = document.getElementById("recipe-embroidery-list");
    embTarget.innerHTML = `
    <div class="procurement-list-item">
      <span>Ubicación Bordados</span>
      <strong>${batch.embroideryLocations}</strong>
    </div>
    <div class="procurement-list-item">
      <span>Total de Programas Ponchados</span>
      <strong>${batch.model === 'Plano' ? '2 programas' : '1 programa'}</strong>
    </div>
  `;

    openModal('batch-recipe-modal');
}

function exportRecipeFile() {
    if (!currentRecipeBatchId) return;
    const batch = batches.find(b => b.id === currentRecipeBatchId);
    if (!batch) return;

    const content = `
========================================
FICHA DE PRODUCCION E INSUMOS - GORRAFLOW
========================================
LOTE: ${batch.id}
TIPO DE GORRA: ${batch.model}
CANTIDAD TOTAL: ${batch.quantity} unidades
FECHA INICIO: ${batch.startDate}
ESTADO DE PRODUCCIÓN: ${batch.status.toUpperCase()}
PRIORIDAD: ${batch.priority.toUpperCase()}

COMPRAS DE TELA E INSUMOS NECESARIOS:
${batch.fabricsNeeded.map(f => `- ${f.name}: ${f.value}`).join("\n")}

CONEXIONES Y HARDWARE TRASERO:
- Cierre: ${batch.hardware}

BORDADOS REQUERIDOS:
- Posiciones: ${batch.embroideryLocations}
========================================
GorraFlow v1.0
  `;

    // Trigger file download to browser client
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `ficha_insumos_${batch.id}.txt`;
    link.click();

    showToast(`💾 Archivo exportado: ficha_insumos_${batch.id}.txt`);
}

// ----------------------------------------------------
// STATISTICS DASHBOARD (SVG CHART ENGINE)
// ----------------------------------------------------
function updateDashboardMetrics() {
    // Count stats
    const countPhotosToday = chats.reduce((acc, chat) => {
        return acc + chat.messages.filter(m => m.type === "media").length;
    }, 0);

    const pendingUnits = orders.filter(o => o.status === "pendiente").reduce((acc, o) => acc + o.quantity, 0);
    const activeBatchesCount = batches.filter(b => b.status !== "terminado").length;
    const completedBatchesCount = batches.filter(b => b.status === "terminado").length;

    document.getElementById("dash-orders-received").textContent = countPhotosToday;
    document.getElementById("dash-caps-qty").textContent = `${pendingUnits} pzas`;
    document.getElementById("dash-active-batches").textContent = activeBatchesCount;
    document.getElementById("dash-completed-lotes").textContent = completedBatchesCount;

    // Render dashboard active batches table
    const tbody = document.getElementById("dash-batches-tbody");
    tbody.innerHTML = "";

    if (batches.length === 0) {
        tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--text-muted);">No hay hojas de producción en curso. Crea un lote en el creador.</td>
      </tr>
    `;
    } else {
        batches.forEach(b => {
            // Stage badge color
            let badgeClass = "badge-gray";
            if (b.status === "espera") badgeClass = "badge-gray";
            if (b.status === "corte") badgeClass = "badge-purple";
            if (b.status === "bordado" || b.status === "costura") badgeClass = "badge-blue";
            if (b.status === "terminado") badgeClass = "badge-green";

            const tr = document.createElement("tr");
            tr.innerHTML = `
        <td><strong>${b.id}</strong></td>
        <td>${b.model}</td>
        <td>
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="display:inline-block; width:12px; height:12px; border-radius:50%; background:${b.mainColor}; border:1px solid #ffffff55;"></span>
            <span style="font-size:0.75rem; color:var(--text-muted);">${b.mainColor}</span>
          </div>
        </td>
        <td><strong>${b.quantity} u.</strong></td>
        <td>${b.startDate}</td>
        <td><span class="badge ${badgeClass}">${b.status.toUpperCase()}</span></td>
        <td><button class="btn-secondary" style="padding:4px 8px; font-size:11px;" onclick="openRecipeModal('${b.id}')">Insumos</button></td>
      `;
            tbody.appendChild(tr);
        });
    }

    // Render Dynamic SVG Charts
    drawDynamicCharts();
}

function updatePendingBatchCount() {
    const pendingCount = orders.filter(o => o.status === "pendiente").length;
    document.getElementById("pending-batch-count").textContent = `${pendingCount} Pedidos sueltos`;
}

function drawDynamicCharts() {
    // 1. Demand Bar Chart calculations
    const colorSummary = {};

    // Calculate quantity per main color from all active batches + pending orders
    orders.forEach(o => {
        // resolve a friendly name for main color
        const colorHex = o.colors.copa;
        colorSummary[colorHex] = (colorSummary[colorHex] || 0) + o.quantity;
    });

    batches.forEach(b => {
        colorSummary[b.mainColor] = (colorSummary[b.mainColor] || 0) + b.quantity;
    });

    const barChartGroup = document.getElementById("bar-chart-bars");
    barChartGroup.innerHTML = "";

    // Pick top key coloring values
    const colorKeys = Object.keys(colorSummary).slice(0, 5); // limit to 5
    if (colorKeys.length === 0) {
        barChartGroup.innerHTML = `<text x="250" y="100" fill="var(--text-muted)" text-anchor="middle" font-size="12">Sin suficientes datos</text>`;
    } else {
        // Max value scale helper
        const maxVal = Math.max(...Object.values(colorSummary), 100);
        const chartHeight = 150; // max height of bars
        const yAxisBase = 180; // lines Y coordinator

        colorKeys.forEach((color, idx) => {
            const val = colorSummary[color];
            const barHeight = (val / maxVal) * chartHeight;
            const x = 70 + (idx * 85);
            const y = yAxisBase - barHeight;

            // Draw bar SVG
            // Label name
            let colorLabel = color;
            if (color === "#1e3a8a") colorLabel = "Azul";
            if (color === "#dc2626") colorLabel = "Rojo";
            if (color === "#000000") colorLabel = "Negro";
            if (color === "#16a34a") colorLabel = "Verde";
            if (color === "#4b5563") colorLabel = "Gris";

            barChartGroup.innerHTML += `
        <!-- Bar rect -->
        <rect x="${x}" y="${y}" width="40" height="${barHeight}" fill="${color}" rx="6" opacity="0.85"></rect>
        <!-- Quantity label -->
        <text x="${x + 20}" y="${y - 8}" fill="white" font-size="10" text-anchor="middle" font-weight="600">${val}</text>
        <!-- X Label color name -->
        <text x="${x + 20}" y="196" fill="var(--text-muted)" font-size="11" text-anchor="middle">${colorLabel}</text>
      `;
        });
    }

    // 2. Models ratio Donut Chart calculation
    let sumPlano = 0;
    let sumCurvo = 0;

    orders.forEach(o => {
        if (o.model === "Plano") sumPlano += o.quantity;
        if (o.model === "Curvo") sumCurvo += o.quantity;
    });
    batches.forEach(b => {
        if (b.model === "Plano") sumPlano += b.quantity;
        if (b.model === "Curvo") sumCurvo += b.quantity;
    });

    const totalModelUnits = sumPlano + sumCurvo;
    document.getElementById("donut-total-count").textContent = totalModelUnits;

    const donutSegments = document.getElementById("donut-segments");
    donutSegments.innerHTML = "";

    if (totalModelUnits === 0) return;

    // Draw stroke dasharray donut segments
    const r = 70;
    const circumference = 2 * Math.PI * r; // ~439.8

    // Plano ratio
    const ratioPlano = sumPlano / totalModelUnits;
    const strokeLengthPlano = ratioPlano * circumference;
    const strokeOffsetPlano = 0;

    // Curvo ratio
    const ratioCurvo = sumCurvo / totalModelUnits;
    const strokeLengthCurvo = ratioCurvo * circumference;
    const strokeOffsetCurvo = -strokeLengthPlano;

    donutSegments.innerHTML += `
    <!-- Segment Plano (Blue) -->
    <circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--accent-primary)" stroke-width="16"
      stroke-dasharray="${strokeLengthPlano} ${circumference - strokeLengthPlano}"
      stroke-dashoffset="${strokeOffsetPlano}" transform="rotate(-90 100 100)"></circle>
      
    <!-- Segment Curvo (Fuchsia) -->
    <circle cx="100" cy="100" r="${r}" fill="none" stroke="var(--accent-secondary)" stroke-width="16"
      stroke-dasharray="${strokeLengthCurvo} ${circumference - strokeLengthCurvo}"
      stroke-dashoffset="${strokeOffsetCurvo}" transform="rotate(-90 100 100)"></circle>
  `;
}

// ----------------------------------------------------
// UI HELPERS (Modals & Toast Toast Notifications)
// ----------------------------------------------------
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add("active");
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove("active");
    currentAnalyzingMsgId = null;
}

function showToast(message) {
    const container = document.getElementById("toast-container");
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"></polyline></svg>
    <span>${message}</span>
  `;
    container.appendChild(toast);

    // Remove toast after 4s
    setTimeout(() => {
        toast.style.animation = "slideIn 0.3s ease reverse";
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

function getTodayDateString() {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0'); // January is 0
    const yyyy = today.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
}
