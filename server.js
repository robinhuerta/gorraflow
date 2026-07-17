// GorraFlow Server - Express + Socket.io + WhatsApp Web.js
// Servidor principal que conecta WhatsApp real con la interfaz GorraFlow

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');
const fs = require('fs');

// ============================================
// 1. EXPRESS + SOCKET.IO SETUP
// ============================================
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());

// Servir archivos estáticos (HTML, CSS, JS, imágenes)
app.use(express.static(path.join(__dirname)));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Crear carpeta uploads si no existe
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// ============================================
// 2. WHATSAPP WEB.JS CLIENT
// ============================================
const waClient = new Client({
    authStrategy: new LocalAuth({
        dataPath: path.join(__dirname, '.wwebjs_auth_v2')
    }),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

// Estado global de chats reales
let realChats = {};    // { chatId: { clientName, phone, avatar, messages: [] } }
let isWAReady = false;
let currentQR = null;

// --- QR Code Event ---
waClient.on('qr', (qr) => {
    currentQR = qr;
    console.log('\n╔══════════════════════════════════════════╗');
    console.log('║   ESCANEA ESTE QR CON TU WHATSAPP       ║');
    console.log('╚══════════════════════════════════════════╝\n');
    qrcode.generate(qr, { small: true });

    // Enviar QR al frontend para mostrarlo en pantalla también
    io.emit('wa-qr', qr);
});

// --- Autenticación exitosa ---
waClient.on('authenticated', () => {
    console.log('✅ WhatsApp autenticado correctamente');
    io.emit('wa-status', { status: 'authenticated', message: 'WhatsApp autenticado' });
});

// --- Cliente listo ---
waClient.on('ready', () => {
    isWAReady = true;
    currentQR = null;
    console.log('🟢 WhatsApp conectado y listo para recibir mensajes');
    io.emit('wa-status', { status: 'ready', message: 'WhatsApp conectado y listo' });
});

// --- Desconexión ---
waClient.on('disconnected', (reason) => {
    isWAReady = false;
    console.log('🔴 WhatsApp desconectado:', reason);
    io.emit('wa-status', { status: 'disconnected', message: `Desconectado: ${reason}` });
});

// --- Mensaje entrante ---
waClient.on('message', async (msg) => {
    try {
        const chat = await msg.getChat();
        if (chat.isGroup) return; // Seguimos ignorando chats de grupo para que no saturen la bandeja


        // Obtener info del contacto
        const contact = await msg.getContact();
        const chatId = msg.from;
        const clientName = contact.pushname || contact.name || msg.from.replace('@c.us', '');
        const phone = msg.from.replace('@c.us', '');

        // Inicializar chat si es nuevo
        if (!realChats[chatId]) {
            realChats[chatId] = {
                id: chatId,
                clientName: clientName,
                phone: phone,
                avatar: clientName.substring(0, 2).toUpperCase(),
                status: 'online',
                unreadCount: 0,
                messages: []
            };
        }

        realChats[chatId].unreadCount++;

        // Construir objeto de mensaje
        const msgObj = {
            id: `msg-${Date.now()}`,
            sender: 'client',
            time: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
            timestamp: Date.now()
        };

        if (msg.hasMedia) {
            // Descargar el archivo multimedia
            const media = await msg.downloadMedia();
            if (media) {
                const extension = media.mimetype.split('/')[1] || 'png';
                const filename = `wa_${Date.now()}.${extension}`;
                const filepath = path.join(uploadsDir, filename);

                // Guardar archivo en disco
                fs.writeFileSync(filepath, media.data, 'base64');

                msgObj.type = 'media';
                msgObj.mediaUrl = `/uploads/${filename}`;
                msgObj.caption = msg.body || '📷 Foto recibida';
                msgObj.analysed = false;

                // Sugerir especificaciones por defecto (el usuario las ajusta manualmente)
                msgObj.suggestedSpecs = {
                    quantity: 50,
                    model: 'Plano',
                    fabricType: 'Dril Algodón',
                    colors: {
                        copa: '#1e3a8a',
                        viseraSup: '#0f172a',
                        viseraInf: '#1e40af',
                        boton: '#0f172a',
                        ojales: '#ffffff'
                    },
                    embroidery: {
                        frontal: true,
                        izquierdo: false,
                        derecho: false,
                        posterior: false
                    }
                };

                console.log(`📷 Imagen recibida de ${clientName}: ${filename}`);
            }
        } else {
            msgObj.type = 'text';
            msgObj.text = msg.body;
            console.log(`💬 Mensaje de ${clientName}: ${msg.body}`);
        }

        // Guardar en el estado
        realChats[chatId].messages.push(msgObj);

        // Emitir al frontend en tiempo real
        io.emit('new-message', {
            chatId: chatId,
            chat: realChats[chatId],
            message: msgObj
        });

    } catch (err) {
        console.error('Error procesando mensaje:', err);
    }
});

// ============================================
// 3. API ENDPOINTS
// ============================================

// Obtener todos los chats actuales
app.get('/api/chats', (req, res) => {
    res.json({
        success: true,
        chats: Object.values(realChats),
        waStatus: isWAReady ? 'ready' : (currentQR ? 'waiting-qr' : 'connecting')
    });
});

// Obtener estado de WhatsApp
app.get('/api/wa-status', (req, res) => {
    res.json({
        connected: isWAReady,
        hasQR: !!currentQR,
        qr: currentQR
    });
});

// Enviar mensaje real al cliente
app.post('/api/send-message', async (req, res) => {
    const { chatId, message } = req.body;

    if (!isWAReady) {
        return res.status(503).json({ success: false, error: 'WhatsApp no está conectado' });
    }

    try {
        await waClient.sendMessage(chatId, message);

        // Guardar en historial local
        const msgObj = {
            id: `msg-${Date.now()}`,
            sender: 'me',
            type: 'text',
            text: message,
            time: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
            timestamp: Date.now()
        };

        if (realChats[chatId]) {
            realChats[chatId].messages.push(msgObj);
        }

        io.emit('message-sent', { chatId, message: msgObj });

        res.json({ success: true, message: msgObj });
        console.log(`📤 Mensaje enviado a ${chatId}: ${message}`);
    } catch (err) {
        console.error('Error enviando mensaje:', err);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================
// 4. SOCKET.IO EVENTS
// ============================================
io.on('connection', (socket) => {
    console.log('🌐 Cliente web conectado al panel GorraFlow');

    // Enviar estado actual de WhatsApp
    if (isWAReady) {
        socket.emit('wa-status', { status: 'ready', message: 'WhatsApp conectado y listo' });
    } else if (currentQR) {
        socket.emit('wa-qr', currentQR);
        socket.emit('wa-status', { status: 'waiting-qr', message: 'Esperando escaneo de QR' });
    } else {
        socket.emit('wa-status', { status: 'connecting', message: 'Conectando a WhatsApp...' });
    }

    // Enviar chats existentes
    socket.emit('load-chats', Object.values(realChats));

    socket.on('disconnect', () => {
        console.log('🔌 Cliente web desconectado');
    });
});

// ============================================
// 5. INICIAR SERVIDOR
// ============================================
const PORT = process.env.PORT || 3003;

server.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════╗
║                                                  ║
║     🧢  G O R R A F L O W  v2.0                 ║
║     Sistema de Pedidos + WhatsApp Real           ║
║                                                  ║
║     Servidor corriendo en:                       ║
║     → http://localhost:${PORT}                     ║
║                                                  ║
║     Esperando código QR de WhatsApp...           ║
║                                                  ║
╚══════════════════════════════════════════════════╝
  `);

    // Inicializar cliente WhatsApp
    waClient.initialize();
});
