const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');
const http = require('http');
const path = require('path');
const fs = require('fs');
const server = http.createServer((req, res) => {
    if (req.url === '/') {
        fs.readFile(path.join(__dirname, 'index.html'), (err, data) => {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(data);
        });
    } else {
        res.writeHead(404);
        res.end('Not found');
    }
});
const wss = new WebSocket.Server({ server });
const clients = new Map();
const users = new Map();
const simpleUsers = [
    { id: 'user1', name: 'Вася', color: '#FF6B6B' },
    { id: 'user2', name: 'Коля', color: '#4ECDC4' },
    { id: 'user3', name: 'Петя', color: '#45B7D1' }
];

function broadcastUsersList() {
    const realUsers = Array.from(users.values());
    const allUsers = [...simpleUsers, ...realUsers];
    const message = JSON.stringify({
        type: 'users_list',
        users: allUsers
    });
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

function broadcastMessage(message, excludeClient = null) {
    clients.forEach((client, id) => {
        if (client !== excludeClient && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(message));
        }
    });
}

wss.on('connection', (ws) => {
    const clientId = uuidv4();
    clients.set(clientId, ws);
    broadcastUsersList();
    
    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            
            if (message.type === 'register') {
                const user = {
                    id: clientId,
                    name: message.name,
                    color: message.color || '#3498db'
                };
                
                users.set(clientId, user);
            
                const userNames = Array.from(users.values()).map(u => u.name);
                const otherUsers = userNames.filter(name => name !== message.name);
                const welcomeMessage = {
                    type: 'system',
                    text: otherUsers.length > 0 
                        ? `Добро пожаловать. В чате уже присутствуют: ${otherUsers.join(', ')}`
                        : 'Добро пожаловать. Вы первый в чате.'
                };
                
                ws.send(JSON.stringify(welcomeMessage));
                broadcastMessage({
                    type: 'system',
                    text: `К нам присоединился ${message.name}`
                }, ws);
                broadcastUsersList();
            } else if (message.type === 'chat_message') {
                const user = users.get(clientId);
                if (!user) return;
                if (message.target === 'all') {
                    broadcastMessage({
                        type: 'chat_message',
                        from: user.name,
                        text: message.text,
                        color: user.color,
                        userId: clientId
                    });
                    
                } else if (message.target) {
                    const targetUser = [...simpleUsers, ...Array.from(users.values())].find(u => u.id === message.target);
                    if (targetUser) {
                        const privateMessage = {
                            type: 'private_message',
                            from: user.name,
                            fromId: clientId,
                            to: targetUser.name,
                            toId: targetUser.id,
                            text: message.text,
                            color: user.color
                        };
                        
                        ws.send(JSON.stringify(privateMessage));
                    }
                }
            }
            
        } catch (error) {
            console.error('Error', error);
        }
    });
    
    ws.on('close', () => {
        const user = users.get(clientId);
        if (user) {
            broadcastMessage({
                type: 'system',
                text: `${user.name} нас покинул.`
            });
            users.delete(clientId);
            broadcastUsersList();
        }
        clients.delete(clientId);
    });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
    console.log(`Сервер запущен http://localhost:8080/`);
});