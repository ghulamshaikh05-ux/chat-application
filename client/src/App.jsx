import React, { useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';

const SERVER_URL = 'http://localhost:3000';

export default function App() {
  const socket = useMemo(() => io(SERVER_URL, { transports: ['websocket'] }), []);

  const [username, setUsername] = useState('');
  const [authedName, setAuthedName] = useState(null);

  const [onlineUsers, setOnlineUsers] = useState([]);

  const [privateWith, setPrivateWith] = useState('');
  const [privateMessages, setPrivateMessages] = useState([]);
  const [privateDraft, setPrivateDraft] = useState('');

  const [groupName, setGroupName] = useState('');
  const [groupMessages, setGroupMessages] = useState([]);
  const [groupDraft, setGroupDraft] = useState('');

  useEffect(() => {
    socket.on('auth:ok', ({ username: u }) => setAuthedName(u));
    socket.on('presence:update', ({ onlineUsers }) => setOnlineUsers(onlineUsers));

    socket.on('private:history', ({ withUser, messages }) => {
      setPrivateWith(withUser);
      setPrivateMessages(messages);
    });

    socket.on('private:new', ({ withUser, message }) => {
      setPrivateWith((prev) => prev || withUser);
      setPrivateMessages((prev) => [...prev, message]);
    });

    socket.on('group:history', ({ groupName, messages }) => {
      setGroupName(groupName);
      setGroupMessages(messages);
    });

    socket.on('group:new', ({ groupName, message }) => {
      setGroupName((prev) => prev || groupName);
      setGroupMessages((prev) => [...prev, message]);
    });

    return () => {
      socket.removeAllListeners();
      socket.close();
    };
  }, [socket]);

  function handleLogin() {
    socket.emit('auth', { username });
  }

  function joinPrivate() {
    socket.emit('private:join', { withUser: privateWith });
    setPrivateMessages([]);
  }

  function sendPrivate() {
    const text = privateDraft;
    if (!text.trim()) return;
    socket.emit('private:send', { withUser: privateWith, content: text });
    setPrivateDraft('');
  }

  function joinGroup() {
    socket.emit('group:join', { groupName });
    setGroupMessages([]);
  }

  function sendGroup() {
    const text = groupDraft;
    if (!text.trim()) return;
    socket.emit('group:send', { groupName, content: text });
    setGroupDraft('');
  }

  return (
    <div className="page">
      <header className="header">
        <div className="title">Socket.io Chat</div>
        <div className="status">
          {authedName ? (
            <span>
              Signed in as <b>{authedName}</b>
            </span>
          ) : (
            <span>Not connected</span>
          )}
        </div>
      </header>

      <main className="grid">
        <section className="panel">
          <h3>Presence</h3>
          <div className="onlineList">
            {onlineUsers.length === 0 ? (
              <div className="muted">No users online</div>
            ) : (
              onlineUsers.map((u) => (
                <div key={u} className="onlineUser">
                  ● {u}
                </div>
              ))
            )}
          </div>

          {!authedName && (
            <div className="login">
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
              />
              <button onClick={handleLogin}>Join</button>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="tabs">
            <div className="tab">
              <h3>Private Chat</h3>
              <div className="row">
                <input
                  value={privateWith}
                  onChange={(e) => setPrivateWith(e.target.value)}
                  placeholder="User to chat with"
                  disabled={!authedName}
                />
                <button onClick={joinPrivate} disabled={!authedName || !privateWith.trim()}>
                  Open
                </button>
              </div>

              <div className="messages" role="log" aria-label="Private messages">
                {privateMessages.length === 0 ? (
                  <div className="muted">No messages yet</div>
                ) : (
                  privateMessages.map((m) => (
                    <div key={m.id} className={m.sender === authedName ? 'msg mine' : 'msg'}>
                      <div className="bubble">{m.content}</div>
                      <div className="meta">
                        <span className="sender">{m.sender}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="composer">
                <input
                  value={privateDraft}
                  onChange={(e) => setPrivateDraft(e.target.value)}
                  placeholder={`Message ${privateWith || 'user'}...`}
                  disabled={!authedName || !privateWith.trim()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendPrivate();
                  }}
                />
                <button onClick={sendPrivate} disabled={!authedName || !privateWith.trim()}>
                  Send
                </button>
              </div>
            </div>

            <div className="tab">
              <h3>Group Chat</h3>
              <div className="row">
                <input
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Group name"
                  disabled={!authedName}
                />
                <button onClick={joinGroup} disabled={!authedName || !groupName.trim()}>
                  Join
                </button>
              </div>

              <div className="messages" role="log" aria-label="Group messages">
                {groupMessages.length === 0 ? (
                  <div className="muted">No messages yet</div>
                ) : (
                  groupMessages.map((m) => (
                    <div key={m.id} className={m.senderId === `user:${authedName?.toLowerCase()}` ? 'msg mine' : 'msg'}>
                      <div className="bubble">{m.content}</div>
                      <div className="meta">
                        <span className="sender">{m.senderId}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="composer">
                <input
                  value={groupDraft}
                  onChange={(e) => setGroupDraft(e.target.value)}
                  placeholder={`Message #${groupName || 'group'}...`}
                  disabled={!authedName || !groupName.trim()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendGroup();
                  }}
                />
                <button onClick={sendGroup} disabled={!authedName || !groupName.trim()}>
                  Send
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

