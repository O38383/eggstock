(() => {
    "use strict";

    const VALID_ROOMS = new Set(["general", "trading", "spawns"]);
    const ROOM_TITLES = {
        general: "💬 #general — Community Hangout",
        trading: "🤝 #trading — Pet Trades & Offers",
        spawns: "🚨 #spawns — Live Egg Drops & Hunts",
    };

    const params = new URLSearchParams(window.location.search);
    const initialRoomParam = params.get("room");
    let currentRoom = VALID_ROOMS.has(initialRoomParam) ? initialRoomParam : "general";

    let ws = null;
    let wsConnected = false;
    let reconnectDelayMs = 1000;
    let reconnectTimer = null;
    let pollTimer = null;
    let lastMessageId = 0;
    let replyToId = null;
    let authUser = null;
    let stickToBottom = true;
    let soundEnabled = localStorage.getItem("es_chat_sound") === "true";
    let audioCtx = null;
    let announceTimer = null;
    let lastTypingSentAt = 0;
    const activeTypers = new Map();
    const messageCache = new Map();
    const mutedUsers = new Set(JSON.parse(localStorage.getItem("es_chat_muted") || "[]"));

    const chatFeed = document.getElementById("chat-feed");
    const chatForm = document.getElementById("chat-form");
    const chatInput = document.getElementById("chat-input");
    const chatSendBtn = document.getElementById("chat-send-btn");
    const chatHeading = document.getElementById("chat-heading");
    const guestNameInput = document.getElementById("guest-name-input");
    const guestIdentityRow = document.getElementById("guest-identity-row");
    const charCountEl = document.getElementById("chat-char-count");
    const errorBanner = document.getElementById("chat-error-banner");
    const errorText = document.getElementById("chat-error-text");
    const errorClose = document.getElementById("chat-error-close");
    const liveStatus = document.getElementById("chat-live-status");
    const typingIndicator = document.getElementById("typing-indicator");
    const connectionModeLabel = document.getElementById("connection-mode-label");
    const wsStatusDot = document.getElementById("ws-status-dot");
    const onlineCountBadge = document.getElementById("online-count-badge");
    const jumpLatestBtn = document.getElementById("jump-latest-btn");
    const replyBar = document.getElementById("reply-bar");
    const replyPreviewText = document.getElementById("reply-preview-text");
    const cancelReplyBtn = document.getElementById("cancel-reply-btn");
    const soundBtn = document.getElementById("chat-sound-btn");
    const soundIcon = document.getElementById("chat-sound-icon");
    const discordLoginBtn = document.getElementById("chat-discord-login");
    const discordBadge = document.getElementById("chat-discord-badge");
    const discordAvatar = document.getElementById("chat-discord-avatar");
    const discordName = document.getElementById("chat-discord-name");
    const mutedCountEl = document.getElementById("muted-count");
    const clearMutedBtn = document.getElementById("clear-muted-btn");

    const bottomSentinel = document.createElement("li");
    bottomSentinel.setAttribute("aria-hidden", "true");
    bottomSentinel.style.cssText = "height: 1px; margin: 0; padding: 0;";

    if (guestNameInput) {
        guestNameInput.value = localStorage.getItem("es_chat_guest_name") || "";
        guestNameInput.addEventListener("input", () => {
            try {
                localStorage.setItem("es_chat_guest_name", guestNameInput.value.slice(0, 20));
            } catch {}
        });
    }

    function updateMutedBadge() {
        if (mutedCountEl) mutedCountEl.textContent = String(mutedUsers.size);
    }
    updateMutedBadge();

    function saveMutedUsers() {
        try {
            localStorage.setItem("es_chat_muted", JSON.stringify([...mutedUsers]));
        } catch {}
        updateMutedBadge();
    }

    function showError(msg) {
        if (!errorBanner || !errorText) return;
        errorText.textContent = msg;
        errorBanner.classList.remove("hidden");
    }

    function hideError() {
        if (errorBanner) errorBanner.classList.add("hidden");
    }

    if (errorClose) errorClose.addEventListener("click", hideError);

    function announcePolite(msg) {
        if (!liveStatus) return;
        clearTimeout(announceTimer);
        announceTimer = setTimeout(() => {
            liveStatus.textContent = msg;
        }, 350);
    }

    function updateSoundUI() {
        if (!soundBtn || !soundIcon) return;
        soundBtn.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
        soundIcon.textContent = soundEnabled ? "volume_up" : "volume_off";
        soundBtn.classList.toggle("text-[#00ff66]", soundEnabled);
        soundBtn.classList.toggle("text-slate-300", !soundEnabled);
    }
    updateSoundUI();

    if (soundBtn) {
        soundBtn.addEventListener("click", () => {
            soundEnabled = !soundEnabled;
            try {
                localStorage.setItem("es_chat_sound", soundEnabled ? "true" : "false");
            } catch {}
            updateSoundUI();
            if (soundEnabled) playDing(540);
        });
    }

    function playDing(freq = 660) {
        if (!soundEnabled) return;
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === "suspended") audioCtx.resume();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.15);
        } catch {}
    }

    function safeAvatarUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== "string") return "";
        try {
            const u = new URL(rawUrl, window.location.origin);
            if (u.origin === window.location.origin && u.pathname.startsWith("/")) {
                return u.pathname;
            }
            if (u.protocol === "https:" && u.hostname === "cdn.discordapp.com") {
                return u.href;
            }
        } catch {}
        return "";
    }

    function formatClockTime(epochSec) {
        if (!epochSec) return "";
        const d = new Date(epochSec * 1000);
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }

    function updateAuthUI(userPayload) {
        if (userPayload && userPayload.authenticated && userPayload.profile) {
            authUser = userPayload.profile;
            if (discordLoginBtn) discordLoginBtn.classList.add("hidden");
            if (discordBadge) {
                discordBadge.classList.remove("hidden");
                discordBadge.classList.add("flex");
            }
            if (discordName) discordName.textContent = authUser.username || "Member";
            const safePic = safeAvatarUrl(authUser.avatar_url);
            if (discordAvatar && safePic) {
                discordAvatar.src = safePic;
                discordAvatar.alt = `${authUser.username || "Discord"} avatar`;
            }
            if (guestIdentityRow) guestIdentityRow.classList.add("hidden");
        } else {
            authUser = null;
            if (discordLoginBtn) discordLoginBtn.classList.remove("hidden");
            if (discordBadge) {
                discordBadge.classList.add("hidden");
                discordBadge.classList.remove("flex");
            }
            if (guestIdentityRow) guestIdentityRow.classList.remove("hidden");
        }
    }

    function updatePresenceUI(online, roomsOnline) {
        if (onlineCountBadge) {
            const count = Number(online || 0);
            onlineCountBadge.textContent = `${count} online`;
        }
        if (roomsOnline && typeof roomsOnline === "object") {
            for (const r of VALID_ROOMS) {
                const el = document.getElementById(`room-count-${r}`);
                if (el) el.textContent = String(roomsOnline[r] ?? 0);
            }
        }
    }

    function setConnectionBadge(stateText, colorClass) {
        if (connectionModeLabel) connectionModeLabel.textContent = stateText;
        if (wsStatusDot) {
            wsStatusDot.className = `w-2 h-2 rounded-full ${colorClass}`;
        }
    }

    function setStickState(atBottom) {
        stickToBottom = atBottom;
        if (!jumpLatestBtn) return;
        const wasVisible = jumpLatestBtn.classList.contains("is-visible");
        jumpLatestBtn.classList.toggle("is-visible", !atBottom);
        if (wasVisible && atBottom && document.activeElement === jumpLatestBtn) {
            chatFeed?.focus?.();
        }
    }

    function scrollToLatest(smooth = false) {
        if (!chatFeed) return;
        if (smooth) {
            bottomSentinel.scrollIntoView({ behavior: "smooth", block: "end" });
        } else {
            chatFeed.scrollTop = chatFeed.scrollHeight;
        }
        setStickState(true);
    }

    if (jumpLatestBtn) {
        jumpLatestBtn.addEventListener("click", () => scrollToLatest(true));
    }

    // Track scroll position cleanly with IntersectionObserver + container scrollability fallback
    if (chatFeed && "IntersectionObserver" in window) {
        const bottomObserver = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    setStickState(entry.isIntersecting);
                }
            },
            { root: chatFeed, threshold: 0.1 }
        );
        bottomObserver.observe(bottomSentinel);

        if (!CSS.supports("container-type", "scroll-state")) {
            chatFeed.addEventListener(
                "scroll",
                () => {
                    const topMore = chatFeed.scrollTop > 4;
                    const botMore = chatFeed.scrollTop + chatFeed.clientHeight < chatFeed.scrollHeight - 4;
                    chatFeed.classList.toggle("more-start", topMore);
                    chatFeed.classList.toggle("more-end", botMore);
                },
                { passive: true }
            );
        }
    }

    function clearReplyTarget() {
        replyToId = null;
        if (replyBar) replyBar.classList.add("hidden");
        if (replyPreviewText) replyPreviewText.textContent = "";
    }

    if (cancelReplyBtn) {
        cancelReplyBtn.addEventListener("click", clearReplyTarget);
    }

    function insertTextAtCursor(snippet) {
        if (!chatInput) return;
        const start = chatInput.selectionStart ?? chatInput.value.length;
        const end = chatInput.selectionEnd ?? chatInput.value.length;
        const nextVal = chatInput.value.slice(0, start) + snippet + chatInput.value.slice(end);
        chatInput.value = nextVal.slice(0, 300);
        const nextPos = Math.min(start + snippet.length, chatInput.value.length);
        chatInput.focus();
        chatInput.setSelectionRange(nextPos, nextPos);
        updateCharCounter();
    }

    function createMessageElement(msg, isLastInitial = false) {
        const li = document.createElement("li");
        li.dataset.msgId = String(msg.id);
        li.className = "border-2 border-black p-2.5 sm:p-3 transition-colors";
        if (isLastInitial) {
            li.classList.add("initial-scroll-target");
        }

        if (msg.author_type === "system") {
            li.classList.add("bg-[#1f102b]", "border-[#ff00ff]");
        } else if (msg.author_type === "discord") {
            li.classList.add("bg-[#141a2b]");
        } else {
            li.classList.add("bg-[#111520]");
        }

        if (msg.reply_preview) {
            const replyBox = document.createElement("div");
            replyBox.className = "text-[11px] font-mono-data text-slate-300 bg-[#0a0d14] border-l-2 border-[#00f0ff] px-2 py-1 mb-2 truncate";
            replyBox.textContent = `↳ ${msg.reply_preview}`;
            if (msg.reply_to_id) {
                replyBox.style.cursor = "pointer";
                replyBox.title = "Jump to original message";
                replyBox.addEventListener("click", () => {
                    const targetEl = chatFeed?.querySelector(`li[data-msg-id="${msg.reply_to_id}"]`);
                    if (targetEl) {
                        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                    }
                });
            }
            li.appendChild(replyBox);
        }

        const header = document.createElement("div");
        header.className = "flex flex-wrap items-center justify-between gap-2 mb-1";

        const authorWrap = document.createElement("div");
        authorWrap.className = "flex items-center gap-2 min-w-0";

        const pic = safeAvatarUrl(msg.avatar_url);
        if (pic) {
            const img = document.createElement("img");
            img.src = pic;
            img.alt = "";
            img.width = 22;
            img.height = 22;
            img.className = "w-5 h-5 rounded-full border border-black object-cover shrink-0";
            authorWrap.appendChild(img);
        }

        const authorBtn = document.createElement("button");
        authorBtn.type = "button";
        authorBtn.className = "font-mono-data font-bold text-xs text-left truncate cursor-pointer hover:underline bg-transparent border-0 p-0";
        authorBtn.style.minBlockSize = "auto";
        if (msg.author_type === "system") {
            authorBtn.classList.add("text-[#ff00ff]");
        } else if (msg.author_type === "discord") {
            authorBtn.classList.add("text-[#00f0ff]");
        } else {
            authorBtn.classList.add("text-[#fbff00]");
        }
        authorBtn.textContent = msg.author_name || "Guest";
        authorBtn.setAttribute("aria-label", `Mention ${msg.author_name}`);
        authorBtn.addEventListener("click", () => {
            if (msg.author_type !== "system") {
                insertTextAtCursor(`@${msg.author_name} `);
            }
        });
        authorWrap.appendChild(authorBtn);

        const badge = document.createElement("span");
        badge.className = "text-[9px] font-mono-data font-black uppercase px-1.5 py-0.5 border border-black shrink-0";
        if (msg.author_type === "system") {
            badge.classList.add("bg-[#ff00ff]", "text-black");
            badge.textContent = "RADAR";
        } else if (msg.author_type === "discord") {
            badge.classList.add("bg-[#5865f2]", "text-white");
            badge.textContent = "DISCORD";
        } else {
            badge.classList.add("bg-[#1f2638]", "text-slate-300");
            badge.textContent = "GUEST";
        }
        authorWrap.appendChild(badge);

        const timeSpan = document.createElement("span");
        timeSpan.className = "text-[10px] font-mono-data text-slate-400 shrink-0";
        timeSpan.textContent = formatClockTime(msg.created_at);
        authorWrap.appendChild(timeSpan);

        header.appendChild(authorWrap);

        if (msg.author_type !== "system") {
            const actionsWrap = document.createElement("div");
            actionsWrap.className = "flex items-center gap-1 shrink-0";

            const replyBtn = document.createElement("button");
            replyBtn.type = "button";
            replyBtn.className = "text-[10px] font-mono-data text-slate-300 hover:text-[#00f0ff] bg-[#181d2c] border border-black px-2 py-0.5 cursor-pointer";
            replyBtn.textContent = "Reply";
            replyBtn.addEventListener("click", () => {
                replyToId = msg.id;
                if (replyBar) replyBar.classList.remove("hidden");
                if (replyPreviewText) replyPreviewText.textContent = `${msg.author_name}: ${msg.message.slice(0, 50)}`;
                chatInput?.focus();
            });
            actionsWrap.appendChild(replyBtn);

            if (msg.author_id) {
                const muteBtn = document.createElement("button");
                muteBtn.type = "button";
                muteBtn.className = "text-[10px] font-mono-data text-slate-400 hover:text-red-300 bg-[#181d2c] border border-black px-2 py-0.5 cursor-pointer";
                muteBtn.textContent = "Mute";
                muteBtn.setAttribute("aria-label", `Mute ${msg.author_name} locally`);
                muteBtn.addEventListener("click", () => {
                    mutedUsers.add(msg.author_id);
                    saveMutedUsers();
                    renderMessages([...messageCache.values()]);
                });
                actionsWrap.appendChild(muteBtn);
            }

            header.appendChild(actionsWrap);
        }

        const body = document.createElement("p");
        body.className = "msg-text text-xs sm:text-sm text-slate-100 leading-relaxed m-0";
        body.textContent = msg.message || "";

        li.appendChild(header);
        li.appendChild(body);
        return li;
    }

    function renderMessages(messages) {
        if (!chatFeed) return;
        messageCache.clear();
        const visible = [];
        for (const m of messages || []) {
            if (!m || !m.id) continue;
            messageCache.set(m.id, m);
            lastMessageId = Math.max(lastMessageId, Number(m.id));
            if (m.author_id && mutedUsers.has(m.author_id)) continue;
            visible.push(m);
        }

        if (visible.length === 0) {
            const emptyLi = document.createElement("li");
            emptyLi.className = "text-center text-xs font-mono-data text-slate-400 py-8 initial-scroll-target";
            emptyLi.textContent = `No messages in #${currentRoom} yet — say hi to start the conversation!`;
            chatFeed.replaceChildren(emptyLi, bottomSentinel);
            return;
        }

        const nodes = visible.map((m, idx) => createMessageElement(m, idx === visible.length - 1));
        nodes.push(bottomSentinel);
        chatFeed.replaceChildren(...nodes);
        scrollToLatest(false);
    }

    function appendMessage(msg) {
        if (!chatFeed || !msg || !msg.id) return;
        if (messageCache.has(msg.id)) return;
        messageCache.set(msg.id, msg);
        lastMessageId = Math.max(lastMessageId, Number(msg.id));
        if (msg.author_id && mutedUsers.has(msg.author_id)) return;

        const loadingEl = document.getElementById("chat-loading-item");
        if (loadingEl) loadingEl.remove();
        if (chatFeed.children.length === 2 && chatFeed.firstElementChild?.textContent?.includes("No messages in #")) {
            chatFeed.firstElementChild.remove();
        }

        const el = createMessageElement(msg, false);
        chatFeed.insertBefore(el, bottomSentinel);

        while (chatFeed.children.length > 160) {
            chatFeed.firstElementChild?.remove();
        }

        if (stickToBottom) {
            scrollToLatest(false);
        }
        announcePolite(`${msg.author_name} said: ${msg.message}`);
        playDing(msg.author_type === "system" ? 880 : 620);
    }

    function renderTypingText() {
        if (!typingIndicator) return;
        const now = Date.now();
        for (const [k, v] of activeTypers.entries()) {
            if (v.expires < now) activeTypers.delete(k);
        }
        if (activeTypers.size === 0) {
            typingIndicator.textContent = "No ads, no popups — be respectful & never share passwords.";
            return;
        }
        const names = [...activeTypers.values()].map((v) => v.name).slice(0, 3);
        typingIndicator.textContent = `${names.join(", ")} ${names.length === 1 ? "is" : "are"} typing...`;
    }

    function updateCharCounter() {
        if (charCountEl && chatInput) {
            charCountEl.textContent = `${chatInput.value.length} / 300`;
        }
    }

    if (chatInput) {
        chatInput.addEventListener("input", () => {
            updateCharCounter();
            hideError();
            if (wsConnected && ws && Date.now() - lastTypingSentAt > 2200) {
                lastTypingSentAt = Date.now();
                ws.send(
                    JSON.stringify({
                        type: "typing",
                        room: currentRoom,
                        guest_name: guestNameInput ? guestNameInput.value : "",
                    })
                );
            }
        });

        // IME-safe Enter submit (ime-safe-enter-submit)
        chatInput.addEventListener("keydown", (event) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                if (event.isComposing || event.keyCode === 229) {
                    return;
                }
                chatForm?.requestSubmit();
            }
        });
    }

    document.querySelectorAll(".quick-chip").forEach((btn) => {
        btn.addEventListener("click", () => {
            insertTextAtCursor(btn.dataset.insert || "");
        });
    });

    if (clearMutedBtn) {
        clearMutedBtn.addEventListener("click", () => {
            mutedUsers.clear();
            saveMutedUsers();
            renderMessages([...messageCache.values()]);
        });
    }

    function switchRoom(nextRoom) {
        if (!VALID_ROOMS.has(nextRoom) || nextRoom === currentRoom) return;
        currentRoom = nextRoom;
        lastMessageId = 0;
        clearReplyTarget();
        activeTypers.clear();
        renderTypingText();

        if (chatHeading) chatHeading.textContent = ROOM_TITLES[currentRoom] || `#${currentRoom}`;
        document.querySelectorAll(".room-btn").forEach((b) => {
            const active = b.dataset.room === currentRoom;
            b.setAttribute("aria-pressed", active ? "true" : "false");
            b.classList.toggle("bg-[#00f0ff]", active);
            b.classList.toggle("text-black", active);
            b.classList.toggle("font-black", active);
            b.classList.toggle("bg-[#131722]", !active);
            b.classList.toggle("text-slate-200", !active);
        });

        const url = new URL(window.location.href);
        url.searchParams.set("room", currentRoom);
        window.history.replaceState({}, "", url.toString());
        announcePolite(`Switched to ${currentRoom} channel`);

        if (wsConnected && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "join_room", room: currentRoom }));
        } else {
            fetchHttpMessages(0, true);
        }
    }

    document.querySelectorAll(".room-btn").forEach((btn) => {
        btn.addEventListener("click", () => switchRoom(btn.dataset.room));
    });

    async function fetchHttpMessages(afterId = 0, replaceAll = false) {
        try {
            const qs = new URLSearchParams({ room: currentRoom, after_id: String(afterId) });
            const res = await fetch(`/api/chat?${qs.toString()}`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) return;
            const data = await res.json();
            if (!data || !data.ok) return;
            updatePresenceUI(data.online, data.rooms_online);
            if (data.user) updateAuthUI(data.user);
            if (replaceAll || afterId === 0) {
                renderMessages(data.messages || []);
            } else {
                for (const m of data.messages || []) {
                    appendMessage(m);
                }
            }
        } catch {}
    }

    function startHttpPolling() {
        if (pollTimer) return;
        setConnectionBadge("HTTP Live Poll", "bg-[#fbff00]");
        fetchHttpMessages(0, true);
        pollTimer = setInterval(() => {
            if (!wsConnected && !document.hidden) {
                fetchHttpMessages(lastMessageId, false);
            }
        }, 3000);
    }

    function stopHttpPolling() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    function connectWebSocket() {
        if (!("WebSocket" in window)) {
            startHttpPolling();
            return;
        }
        const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
        const qs = new URLSearchParams({ room: currentRoom });
        const wsUrl = `${proto}//${window.location.host}/ws/chat?${qs.toString()}`;
        setConnectionBadge("Connecting...", "bg-amber-400 animate-pulse");

        try {
            ws = new WebSocket(wsUrl);
        } catch {
            startHttpPolling();
            return;
        }

        ws.addEventListener("open", () => {
            wsConnected = true;
            reconnectDelayMs = 1000;
            stopHttpPolling();
            setConnectionBadge("Real-Time WS", "bg-[#00ff66]");
        });

        ws.addEventListener("message", (event) => {
            let payload = null;
            try {
                payload = JSON.parse(event.data);
            } catch {
                return;
            }
            if (!payload || typeof payload !== "object") return;

            if (payload.type === "init") {
                if (payload.user) updateAuthUI(payload.user);
                updatePresenceUI(payload.online, payload.rooms_online);
                renderMessages(payload.messages || []);
            } else if (payload.type === "room_history") {
                if (payload.room === currentRoom) {
                    renderMessages(payload.messages || []);
                }
                updatePresenceUI(payload.online, payload.rooms_online);
            } else if (payload.type === "message") {
                if (payload.room === currentRoom && payload.message) {
                    appendMessage(payload.message);
                }
            } else if (payload.type === "presence") {
                updatePresenceUI(payload.online, payload.rooms_online);
            } else if (payload.type === "typing") {
                if (payload.room === currentRoom && payload.name) {
                    activeTypers.set(payload.client_id || payload.name, {
                        name: payload.name,
                        expires: Date.now() + 2800,
                    });
                    renderTypingText();
                    setTimeout(renderTypingText, 2900);
                }
            } else if (payload.type === "spawn_alert" && payload.drop) {
                updateRadarDropBanner(payload.drop);
            } else if (payload.type === "error" && payload.message) {
                showError(payload.message);
            }
        });

        ws.addEventListener("close", () => {
            wsConnected = false;
            ws = null;
            startHttpPolling();
            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
                reconnectDelayMs = Math.min(reconnectDelayMs * 2, 15000);
                connectWebSocket();
            }, reconnectDelayMs);
        });

        ws.addEventListener("error", () => {
            wsConnected = false;
        });
    }

    if (chatForm) {
        chatForm.addEventListener("submit", async (event) => {
            event.preventDefault();
            hideError();
            if (!chatInput) return;
            const rawText = chatInput.value.trim();
            if (!rawText) return;

            const guestName = guestNameInput ? guestNameInput.value.trim() : "";
            const sendPayload = {
                room: currentRoom,
                text: rawText,
                guest_name: guestName,
                reply_to_id: replyToId,
            };

            if (wsConnected && ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "message", ...sendPayload }));
                chatInput.value = "";
                updateCharCounter();
                clearReplyTarget();
                scrollToLatest(true);
                return;
            }

            // HTTP fallback submit
            if (chatSendBtn) chatSendBtn.disabled = true;
            try {
                const headers = { "Content-Type": "application/json" };
                if (window.__ES_TOKEN) headers["X-EggStock-Token"] = window.__ES_TOKEN;
                const res = await fetch("/api/chat", {
                    method: "POST",
                    headers,
                    body: JSON.stringify(sendPayload),
                    signal: AbortSignal.timeout(8000),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.ok) {
                    showError(data.error || "Could not send message. Please wait a second and try again.");
                } else {
                    if (data.message) appendMessage(data.message);
                    chatInput.value = "";
                    updateCharCounter();
                    clearReplyTarget();
                    scrollToLatest(true);
                }
            } catch {
                showError("Network error while sending message.");
            } finally {
                if (chatSendBtn) chatSendBtn.disabled = false;
            }
        });
    }

    function updateRadarDropBanner(drop) {
        const dropEl = document.getElementById("chat-radar-drop");
        if (!dropEl || !drop) return;
        const rarity = (drop.rarity || "Secret").toUpperCase();
        const egg = drop.egg || "Unknown Egg";
        const loc = drop.location || "Active World";
        dropEl.textContent = `${rarity}: ${egg} @ ${loc}`;
    }

    async function pollLiveRadarStrip() {
        try {
            const headers = {};
            if (window.__ES_TOKEN) headers["X-EggStock-Token"] = window.__ES_TOKEN;
            const res = await fetch("/api/status", { headers, signal: AbortSignal.timeout(8000) });
            if (!res.ok) return;
            const d = await res.json();
            if (d.last_drop) updateRadarDropBanner(d.last_drop);
            const waveEl = document.getElementById("chat-radar-wave");
            if (waveEl && d.next_wave_estimate?.overall) {
                const sec = Math.max(0, Math.floor(d.next_wave_estimate.overall.remaining_seconds || 0));
                const mm = String(Math.floor(sec / 60)).padStart(2, "0");
                const ss = String(sec % 60).padStart(2, "0");
                waveEl.textContent = `${mm}:${ss}`;
            }
            const plEl = document.getElementById("chat-radar-players");
            if (plEl && d.playing_now) {
                plEl.textContent = Number(d.playing_now).toLocaleString("en-US");
            }
        } catch {}
    }

    // Apply initial room UI highlight if loaded via ?room=trading / ?room=spawns
    if (currentRoom !== "general") {
        const startRoom = currentRoom;
        currentRoom = "general";
        switchRoom(startRoom);
    }

    connectWebSocket();
    pollLiveRadarStrip();
    setInterval(() => {
        if (!document.hidden) pollLiveRadarStrip();
    }, 20000);
})();
