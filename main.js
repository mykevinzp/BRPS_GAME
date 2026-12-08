(() => {
    'use strict'

    const CHOICES = ['bomb', 'rock', 'paper', 'scissors']

    // Each key beats the choices listed in its array.
    const BEATS = {
        bomb: ['rock', 'paper'],
        rock: ['scissors'],
        paper: ['rock'],
        scissors: ['bomb', 'paper'],
    }

    // Player vs computer shortcuts (B, R, P, S).
    const CHOICE_KEYS = { b: 'bomb', r: 'rock', p: 'paper', s: 'scissors' }

    const WINNING_SCORE = 3
    const ROUND_DELAY_MS = 2000
    const REVEAL_DELAY_MS = 500
    const GAME_OVER_DELAY_MS = 800
    const GAME_OVER_SECONDS = 15
    const QUIZ_QUESTIONS = 3
    const BLANK_IMAGE = './image/blank.png'

    // Player vs player timing
    const READY_STEP_MS = 700   // each step of the 3-2-1 before reels move
    const PVP_RESULT_MS = 1200  // how long a result stays up before the next round

    // Player vs player reels
    const REEL_ITEM_W = 96
    const REEL_QUEUE = 16        // moves kept in each reel's stream
    const REEL_SPEED_MIN = 2000  // pixels per second
    const REEL_SPEED_MAX = 2900

    // Saved on this device only (settings and stats).
    const STORAGE_KEY = 'brps-v1'
    const DEFAULT_SETTINGS = { sound: true, haptics: true }
    const DEFAULT_STATS = { matchesPlayed: 0, matchesWon: 0, roundsPlayed: 0, roundsWon: 0, streak: 0, bestStreak: 0 }

    const readStorage = () => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}
        } catch (error) {
            return {}
        }
    }

    const writeStorage = data => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
        } catch (error) {
            // Storage can be blocked (private mode). The game still works without saving.
        }
    }

    const saved = readStorage()
    const store = {
        settings: { ...DEFAULT_SETTINGS, ...saved.settings },
        stats: { ...DEFAULT_STATS, ...saved.stats },
    }

    const persist = () => writeStorage({ settings: store.settings, stats: store.stats })

    // ---------- Sound and vibration ----------

    let audioCtx = null

    // Short synthesized tones, so the game needs no sound files.
    const tone = (freq, delay, duration, type = 'sine', volume = 0.15) => {
        if (!store.settings.sound) return
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)()
            if (audioCtx.state === 'suspended') audioCtx.resume()
            const t = audioCtx.currentTime + delay
            const osc = audioCtx.createOscillator()
            const gain = audioCtx.createGain()
            osc.type = type
            osc.frequency.setValueAtTime(freq, t)
            gain.gain.setValueAtTime(volume, t)
            gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
            osc.connect(gain).connect(audioCtx.destination)
            osc.start(t)
            osc.stop(t + duration + 0.02)
        } catch (error) {
            // Audio not available on this device. Play on silently.
        }
    }

    const SOUNDS = {
        tap: () => tone(520, 0, 0.06, 'square', 0.05),
        tick: () => tone(660, 0, 0.08, 'square', 0.08),
        go: () => { tone(880, 0, 0.15, 'triangle'); tone(1320, 0.12, 0.2, 'triangle') },
        win: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.18, 'triangle')),
        lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.12, 0.2, 'sawtooth', 0.08)),
        draw: () => { tone(440, 0, 0.15); tone(440, 0.15, 0.15) },
        fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.3, 'triangle')),
    }

    const buzz = pattern => {
        if (store.settings.haptics && navigator.vibrate) navigator.vibrate(pattern)
    }

    const feedback = result => {
        if (result === 'win') { SOUNDS.win(); buzz([30, 40, 30]) }
        else if (result === 'lose') { SOUNDS.lose(); buzz(80) }
        else { SOUNDS.draw(); buzz(15) }
    }

    const tapFeedback = () => {
        SOUNDS.tap()
        buzz(10)
    }

    // ---------- Text and layout ----------

    const randomChoice = () => CHOICES[Math.floor(Math.random() * CHOICES.length)]

    const makeItem = choice => {
        const item = document.createElement('div')
        item.className = 'reel-item'
        const img = document.createElement('img')
        img.src = `./image/${choice}.png`
        img.alt = ''
        item.appendChild(img)
        return item
    }

    // Keep a reel's stream in step with the window: moves that scroll off one
    // end are replaced with new random moves at the other end.
    const normalizeReel = reel => {
        while (reel.x > 0) {
            reel.x -= REEL_ITEM_W
            const choice = randomChoice()
            reel.queue.unshift(choice)
            reel.queue.pop()
            reel.track.insertBefore(makeItem(choice), reel.track.firstChild)
            reel.track.lastElementChild.remove()
        }
        while (reel.x <= -REEL_ITEM_W) {
            reel.x += REEL_ITEM_W
            const choice = randomChoice()
            reel.queue.shift()
            reel.queue.push(choice)
            reel.track.firstElementChild.remove()
            reel.track.appendChild(makeItem(choice))
        }
    }

    const NAMES = {
        pvc: { left: 'You', leftVerb: 'win', right: 'Computer' },
        pvp: { left: 'Player 1', leftVerb: 'wins', right: 'Player 2' },
    }

    const RESULT_TEXT = {
        pvc: { win: 'You win the round', lose: 'Computer wins the round', draw: "It's a draw" },
        pvp: { win: 'Player 1 wins the round', lose: 'Player 2 wins the round', draw: "It's a draw" },
    }

    const qs = (selector, root = document) => root.querySelector(selector)

    const el = {
        scoreboard: qs('.scoreboard'),
        intro: qs('.intro'),
        startButton: qs('.start-btn'),
        modeButtons: document.querySelectorAll('.mode-btn'),
        match: qs('.match'),
        winner: qs('.winner'),
        options: document.querySelectorAll('.options button'),
        playerHand: qs('.player-hand'),
        computerHand: qs('.computer-hand'),
        pvp: qs('.pvp'),
        pvpStatus: qs('.pvp-status'),
        stops: document.querySelectorAll('.stop'),
        playerScore: document.getElementById('pscore-change'),
        computerScore: document.getElementById('cscore-change'),
        leftLabel: qs('.score-left'),
        rightLabel: qs('.score-right'),
        gameOver: qs('.game-over'),
        finalScore: qs('.final-score'),
        countdown: qs('.countdown-count'),
        playAgain: qs('.play-again'),
        countdownLine: qs('.countdown'),
        controls: qs('.game-controls'),
        pauseButton: qs('.pause-btn'),
        exitButton: qs('.exit-btn'),
        pauseOverlay: qs('.pause-overlay'),
        resumeButton: qs('.resume'),
        exitGameButton: qs('.exit-game'),
        tipCard: qs('.tip-card'),
        tipText: qs('.tip-text'),
        quiz: qs('.quiz'),
        quizProgress: qs('.quiz-progress'),
        quizQuestion: qs('.quiz-question'),
        quizOptions: qs('.quiz-options'),
        quizFeedback: qs('.quiz-feedback'),
        quizNext: qs('.quiz-next'),
        panels: document.querySelectorAll('.panel'),
        menuButtons: document.querySelectorAll('.menu-btn'),
        backButtons: document.querySelectorAll('.panel .back'),
        soundToggle: document.getElementById('opt-sound'),
        hapticsToggle: document.getElementById('opt-haptics'),
        resetStats: qs('.reset-stats'),
    }

    // "player" is the left side (You / Player 1), "computer" the right side.
    const state = {
        mode: 'pvc',
        player: 0,
        computer: 0,
        busy: false,
        matchRounds: 0,      // player vs computer only, for stats
        matchRoundWins: 0,
    }

    const reels = []
    // Timers keep their remaining time so a pause can freeze them.
    const timers = new Map()
    let nextTimerId = 1
    let paused = false
    let countdownTimer = null

    const show = node => {
        node.classList.remove('fadeOut')
        node.classList.add('fadeIn')
    }

    const hide = node => {
        node.classList.remove('fadeIn')
        node.classList.add('fadeOut')
    }

    const isVisible = node => node.classList.contains('fadeIn')

    const activeMatchScreen = () => (state.mode === 'pvp' ? el.pvp : el.match)

    const scheduleTimer = (id, entry) => {
        entry.started = performance.now()
        entry.handle = setTimeout(() => {
            timers.delete(id)
            entry.fn()
        }, entry.remaining)
    }

    const later = (fn, ms) => {
        const id = nextTimerId++
        const entry = { fn, remaining: ms, started: 0, handle: null }
        timers.set(id, entry)
        if (!paused) scheduleTimer(id, entry)
        return id
    }

    const pauseTimers = () => timers.forEach(entry => {
        if (entry.handle === null) return
        clearTimeout(entry.handle)
        entry.remaining = Math.max(0, entry.remaining - (performance.now() - entry.started))
        entry.handle = null
    })

    const resumeTimers = () => timers.forEach((entry, id) => {
        if (entry.handle === null) scheduleTimer(id, entry)
    })

    const clearTimers = () => {
        timers.forEach(entry => clearTimeout(entry.handle))
        timers.clear()
        clearInterval(countdownTimer)
        countdownTimer = null
    }

    const renderScore = () => {
        el.playerScore.textContent = state.player
        el.computerScore.textContent = state.computer
    }

    const setStatus = text => {
        el.winner.textContent = text
        el.pvpStatus.textContent = text
    }

    const setOptionsEnabled = enabled => {
        el.options.forEach(button => { button.disabled = !enabled })
    }

    const isOver = () => state.player >= WINNING_SCORE || state.computer >= WINNING_SCORE

    const getResult = (leftChoice, rightChoice) => {
        if (leftChoice === rightChoice) return 'draw'
        return BEATS[leftChoice].includes(rightChoice) ? 'win' : 'lose'
    }

    // ---------- Stats ----------

    const recordMatch = () => {
        if (state.mode !== 'pvc') return
        const s = store.stats
        const won = state.player > state.computer

        s.matchesPlayed++
        if (won) {
            s.matchesWon++
            s.streak++
            s.bestStreak = Math.max(s.bestStreak, s.streak)
        } else {
            s.streak = 0
        }
        s.roundsPlayed += state.matchRounds
        s.roundsWon += state.matchRoundWins
        persist()
    }

    const renderStats = () => {
        const s = store.stats
        const values = {
            matchesPlayed: s.matchesPlayed,
            matchesWon: s.matchesWon,
            roundsPlayed: s.roundsPlayed,
            roundsWon: s.roundsWon,
            winRate: s.matchesPlayed ? `${Math.round((100 * s.matchesWon) / s.matchesPlayed)}%` : '–',
            bestStreak: s.bestStreak,
        }
        Object.entries(values).forEach(([key, value]) => {
            qs(`[data-stat="${key}"]`).textContent = value
        })
    }

    // ---------- Panels: rules, stats, settings ----------

    const openPanel = name => {
        hide(el.intro)
        el.panels.forEach(panel => {
            if (panel.dataset.screen === name) show(panel)
            else hide(panel)
        })
        if (name === 'stats') renderStats()
        if (name === 'settings') {
            el.soundToggle.checked = store.settings.sound
            el.hapticsToggle.checked = store.settings.haptics
        }
    }

    const closePanel = () => {
        el.panels.forEach(hide)
        show(el.intro)
    }

    // ---------- Player vs computer ----------

    const playRound = playerChoice => {
        // Ignore clicks and key presses while a round is still running.
        if (state.busy || paused) return
        state.busy = true
        setOptionsEnabled(false)
        tapFeedback()

        const computerChoice = randomChoice()

        el.playerHand.classList.add('shake')
        el.computerHand.classList.add('shake')

        later(() => {
            const result = getResult(playerChoice, computerChoice)

            if (result === 'win') state.player++
            if (result === 'lose') state.computer++
            state.matchRounds++
            if (result === 'win') state.matchRoundWins++

            setStatus(RESULT_TEXT.pvc[result])
            el.playerHand.src = `./image/${playerChoice}.png`
            el.computerHand.src = `./image/${computerChoice}.png`
            el.playerHand.classList.remove('shake')
            el.computerHand.classList.remove('shake')
            renderScore()
            feedback(result)

            if (isOver()) {
                endMatch()
            } else {
                state.busy = false
                setOptionsEnabled(true)
            }
        }, ROUND_DELAY_MS)
    }

    // ---------- Player vs player ----------

    const placeReel = reel => {
        reel.track.style.transform = `translateX(${reel.x}px)`
    }

    const setupReels = () => {
        document.querySelectorAll('.reel').forEach(lane => {
            const track = qs('.reel-track', lane)

            const reel = {
                lane,
                track,
                windowEl: qs('.reel-window', lane),
                stopButton: document.querySelector(`.stop[data-player="${lane.dataset.player}"]`),
                queue: [],           // the moves in order, left to right
                x: -Math.random() * REEL_ITEM_W,
                speed: REEL_SPEED_MIN,
                spinning: false,
                choice: null,
            }

            for (let i = 0; i < REEL_QUEUE; i++) {
                const choice = randomChoice()
                reel.queue.push(choice)
                track.appendChild(makeItem(choice))
            }

            placeReel(reel)
            reels.push(reel)
        })
    }

    let lastFrame = performance.now()

    const animateReels = now => {
        const dt = paused ? 0 : Math.min(now - lastFrame, 64) / 1000
        lastFrame = now

        reels.forEach(reel => {
            if (!reel.spinning) return
            reel.x -= reel.speed * dt
            normalizeReel(reel)
            placeReel(reel)
        })

        requestAnimationFrame(animateReels)
    }

    // Ready countdown (3, 2, 1), then the reels start moving.
    const startPvpRound = () => {
        reels.forEach(reel => {
            reel.spinning = false
            reel.choice = null
            reel.lane.classList.remove('locked')
            reel.stopButton.disabled = true
        })

        ;[3, 2, 1].forEach((count, step) => {
            later(() => {
                setStatus(`Ready... ${count}`)
                SOUNDS.tick()
            }, step * READY_STEP_MS)
        })

        later(() => {
            setStatus('Stop the reels!')
            SOUNDS.go()
            reels.forEach(reel => {
                reel.spinning = true
                reel.speed = REEL_SPEED_MIN + Math.random() * (REEL_SPEED_MAX - REEL_SPEED_MIN)
                reel.stopButton.disabled = false
            })
        }, 3 * READY_STEP_MS)
    }

    // Lock a reel on the move closest to the marker.
    const stopReel = reel => {
        if (!reel.spinning || paused) return
        tapFeedback()

        const centre = reel.windowEl.clientWidth / 2
        const index = Math.round((centre - reel.x) / REEL_ITEM_W - 0.5)
        reel.choice = reel.queue[index]

        // Snap the chosen move exactly under the marker, then keep the stream in range.
        reel.x = centre - (index + 0.5) * REEL_ITEM_W
        normalizeReel(reel)
        placeReel(reel)

        reel.spinning = false
        reel.lane.classList.add('locked')
        reel.stopButton.disabled = true

        if (reels.every(r => !r.spinning)) {
            later(revealPvpRound, REVEAL_DELAY_MS)
        } else {
            setStatus('Waiting for the other player...')
        }
    }

    const revealPvpRound = () => {
        const [first, second] = reels
        const result = getResult(first.choice, second.choice)

        if (result === 'win') state.player++
        if (result === 'lose') state.computer++

        setStatus(RESULT_TEXT.pvp[result])
        renderScore()
        feedback(result)

        if (isOver()) {
            endMatch()
        } else {
            later(startPvpRound, PVP_RESULT_MS)
        }
    }

    // ---------- Shared: game over, countdown, reset ----------

    const endMatch = () => {
        // Scoring stops here. Nothing else can start until the game is reset.
        hide(activeMatchScreen())
        el.controls.classList.add('hidden')
        recordMatch()

        const names = NAMES[state.mode]
        el.finalScore.textContent = state.player > state.computer
            ? `${names.left} ${names.leftVerb} ${state.player} – ${state.computer}`
            : `${names.right} wins ${state.computer} – ${state.player}`

        later(showGameOver, GAME_OVER_DELAY_MS)
    }

    // ---------- Security tips and quiz (game-over screen) ----------

    const TIPS = [
        'Check whether a message comes from a reliable, official source before you forward it.',
        'Write down the place, date and time of what you saw. Describe it, and do not guess who is responsible.',
        'Do not post names, addresses or photos based on rumour. This can put innocent people in danger.',
        'Stay away from suspicious objects. Do not touch or move them.',
        'If you are in danger, move away and call 112 when it is safe to do so.',
        'Stop and check before spreading fear. Rumours spread fast and can cause panic.',
        'Check on neighbours, especially children, older people and displaced families.',
        'Share your report only with the police, NSCDC or another official channel.',
    ]

    const QUESTIONS = [
        {
            q: "What is Nigeria's national emergency number?",
            options: ['112', '199', '911'],
            answer: 0,
            explain: '112 is the national emergency number.',
        },
        {
            q: 'You see a suspicious object. What should you do?',
            options: ['Pick it up to check it', 'Move away and call 112 when it is safe', 'Take a photo and post it'],
            answer: 1,
            explain: 'Do not touch or move suspicious objects. Move away and report.',
        },
        {
            q: 'Before you forward a message, what should you check?',
            options: ['Whether it comes from a reliable, official source', 'Whether it has many likes', 'Nothing, forward it quickly to warn people'],
            answer: 0,
            explain: 'Rumours spread fast. Check the source first.',
        },
        {
            q: 'Who should you share a security report with?',
            options: ['The police, NSCDC or another official channel', 'Anyone on social media', 'Only your neighbours in a group chat'],
            answer: 0,
            explain: 'Official channels can act on reports safely.',
        },
        {
            q: 'Should you post photos of injured people or victims?',
            options: ['Yes, to raise awareness', 'No, do not share them', 'Yes, if you blur the faces'],
            answer: 1,
            explain: 'Sharing these images can harm victims and their families.',
        },
        {
            q: 'What helps most when you report something?',
            options: ['The place, date and time, and what you saw', 'Your guess about who is responsible', 'Rumours you heard from others'],
            answer: 0,
            explain: 'Describe what you observed. Do not guess identities or motives.',
        },
        {
            q: 'Rumours are causing fear in your area. What should you do?',
            options: ['Spread them to warn people', 'Stop and check the facts before sharing', 'Share them only with close friends'],
            answer: 1,
            explain: 'Checking before sharing helps stop panic.',
        },
        {
            q: 'Can you ask for your identity to be kept confidential when you report?',
            options: ['Yes, you can ask for that', 'No, reports are never confidential', 'Only if you pay a fee'],
            answer: 0,
            explain: 'You can ask for confidentiality when you report.',
        },
    ]

    const shuffle = list => list
        .map(item => ({ item, key: Math.random() }))
        .sort((a, b) => a.key - b.key)
        .map(entry => entry.item)

    let quizQueue = []
    let quizIndex = 0
    let quizScore = 0
    let quizAnswered = false

    const askQuestion = () => {
        const q = quizQueue[quizIndex]
        quizAnswered = false
        el.quizProgress.textContent = `Question ${quizIndex + 1} of ${quizQueue.length}`
        el.quizQuestion.textContent = q.q
        el.quizFeedback.textContent = ''
        el.quizNext.classList.add('hidden')
        el.quizOptions.innerHTML = ''
        q.options.forEach((text, i) => {
            const button = document.createElement('button')
            button.type = 'button'
            button.className = 'quiz-option'
            button.textContent = text
            button.addEventListener('click', () => answerQuestion(i))
            el.quizOptions.appendChild(button)
        })
    }

    const answerQuestion = choice => {
        if (quizAnswered) return
        quizAnswered = true
        const q = quizQueue[quizIndex]
        el.quizOptions.querySelectorAll('button').forEach((button, i) => {
            button.disabled = true
            if (i === q.answer) button.classList.add('correct')
            else if (i === choice) button.classList.add('wrong')
        })
        const right = choice === q.answer
        if (right) quizScore++
        el.quizFeedback.textContent = (right ? 'Correct. ' : 'Not quite. ') + q.explain
        el.quizNext.textContent = quizIndex === quizQueue.length - 1 ? 'See result' : 'Next'
        el.quizNext.classList.remove('hidden')
    }

    const nextQuestion = () => {
        if (quizIndex < quizQueue.length - 1) {
            quizIndex++
            askQuestion()
            return
        }
        el.quizProgress.textContent = ''
        el.quizQuestion.textContent = `You got ${quizScore} of ${quizQueue.length} right.`
        el.quizOptions.innerHTML = ''
        el.quizFeedback.textContent = quizScore === quizQueue.length
            ? 'Well done. Stay alert and report safely.'
            : 'You can review the safety page any time from the start screen.'
        el.quizNext.classList.add('hidden')
        startCountdown()
    }

    const startQuiz = () => {
        quizQueue = shuffle(QUESTIONS).slice(0, QUIZ_QUESTIONS)
        quizIndex = 0
        quizScore = 0
        el.quiz.classList.remove('hidden')
        askQuestion()
    }

    const showTip = () => {
        el.tipText.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]
        el.tipCard.classList.remove('hidden')
    }

    const startCountdown = () => {
        clearInterval(countdownTimer)
        let remaining = GAME_OVER_SECONDS
        el.countdown.textContent = remaining
        el.countdownLine.classList.remove('hidden')

        countdownTimer = setInterval(() => {
            remaining--
            el.countdown.textContent = remaining
            if (remaining === 0) returnHome()
        }, 1000)
    }

    const showGameOver = () => {
        el.tipCard.classList.add('hidden')
        el.quiz.classList.add('hidden')
        el.countdownLine.classList.add('hidden')
        show(el.gameOver)
        SOUNDS.fanfare()
        buzz([100, 50, 100, 50, 200])

        // Lost a player vs computer match: quiz, then the countdown.
        // Won a match, or a player vs player match: a tip, with the countdown running.
        if (state.mode === 'pvc' && state.player < state.computer) {
            startQuiz()
        } else {
            showTip()
            startCountdown()
        }
    }

    const resetState = () => {
        state.player = 0
        state.computer = 0
        state.busy = false
        state.matchRounds = 0
        state.matchRoundWins = 0
        setOptionsEnabled(true)

        reels.forEach(reel => {
            reel.spinning = false
            reel.choice = null
            reel.lane.classList.remove('locked')
            reel.stopButton.disabled = true
        })

        renderScore()
        setStatus('Choose an option')
        el.playerHand.src = BLANK_IMAGE
        el.computerHand.src = BLANK_IMAGE
    }

    // Back to the start screen (after the countdown ends).
    const returnHome = () => {
        clearTimers()
        resetState()
        el.controls.classList.add('hidden')
        hide(el.gameOver)
        hide(el.match)
        hide(el.pvp)
        el.scoreboard.classList.add('hidden')
        show(el.intro)
    }

    // Straight into a new match from the game-over screen.
    const playAgain = () => {
        clearTimers()
        resetState()
        hide(el.gameOver)
        el.controls.classList.remove('hidden')

        if (state.mode === 'pvp') {
            show(el.pvp)
            startPvpRound()
        } else {
            show(el.match)
        }
    }

    // ---------- Pause and exit ----------

    const inPlay = () => !el.controls.classList.contains('hidden')

    const setPaused = value => {
        if (value && !inPlay()) return
        paused = value
        el.pauseOverlay.classList.toggle('hidden', !paused)
        if (paused) pauseTimers()
        else resumeTimers()
    }

    const togglePause = () => setPaused(!paused)

    const exitToHome = () => {
        paused = false
        el.pauseOverlay.classList.add('hidden')
        returnHome()
    }

    // ---------- Wiring ----------

    el.modeButtons.forEach(button => {
        button.addEventListener('click', () => {
            state.mode = button.dataset.mode
            el.modeButtons.forEach(other => {
                const selected = other === button
                other.classList.toggle('selected', selected)
                other.setAttribute('aria-pressed', String(selected))
            })
        })
    })

    el.startButton.addEventListener('click', () => {
        const names = NAMES[state.mode]
        el.leftLabel.textContent = names.left
        el.rightLabel.textContent = names.right

        el.scoreboard.classList.remove('hidden')
        el.controls.classList.remove('hidden')
        hide(el.intro)
        if (state.mode === 'pvp') {
            show(el.pvp)
            startPvpRound()
        } else {
            show(el.match)
        }
    })

    el.menuButtons.forEach(button => {
        button.addEventListener('click', () => openPanel(button.dataset.screen))
    })

    el.backButtons.forEach(button => {
        button.addEventListener('click', closePanel)
    })

    el.soundToggle.addEventListener('change', () => {
        store.settings.sound = el.soundToggle.checked
        persist()
        if (store.settings.sound) SOUNDS.tap()
    })

    el.hapticsToggle.addEventListener('change', () => {
        store.settings.haptics = el.hapticsToggle.checked
        persist()
        buzz(10)
    })

    el.resetStats.addEventListener('click', () => {
        if (!window.confirm('Reset all stats saved on this device?')) return
        store.stats = { ...DEFAULT_STATS }
        persist()
        renderStats()
    })

    el.options.forEach(button => {
        button.addEventListener('click', () => playRound(button.dataset.choice))
    })

    // pointerdown fires the moment a finger touches, so two players can
    // stop their reels at the same time. Keyboard presses use the keydown listener.
    el.stops.forEach(button => {
        button.addEventListener('pointerdown', event => {
            if (event.button > 0) return // ignore right and middle mouse buttons
            event.preventDefault()
            stopReel(reels[Number(button.dataset.player) - 1])
        })
    })

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault()
            togglePause()
            return
        }

        // Skip key-repeat and shortcuts such as Ctrl+R or Cmd+S.
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
        if (paused) return

        if (state.mode === 'pvp') {
            if (!isVisible(el.pvp)) return
            if (event.key === ' ' || event.code === 'Space') {
                event.preventDefault()
                stopReel(reels[0])
            } else if (event.key === 'Enter') {
                event.preventDefault()
                stopReel(reels[1])
            }
            return
        }

        const choice = CHOICE_KEYS[event.key.toLowerCase()]
        if (!choice || !isVisible(el.match)) return
        playRound(choice)
    })

    el.playAgain.addEventListener('click', playAgain)
    el.quizNext.addEventListener('click', nextQuestion)
    el.pauseButton.addEventListener('click', () => setPaused(true))
    el.resumeButton.addEventListener('click', () => setPaused(false))
    el.exitButton.addEventListener('click', exitToHome)
    el.exitGameButton.addEventListener('click', exitToHome)

    setupReels()
    requestAnimationFrame(animateReels)

    // Add-to-home-screen prompt. Chrome/Edge/Android use the install event;
    // iPhone/iPad (Safari) get a one-line hint instead. Dismissal is remembered.
    ;(() => {
        const banner = document.querySelector('.install-banner')
        if (!banner) return
        const KEY = 'brps-install-dismissed'
        const read = () => { try { return localStorage.getItem(KEY) === '1' } catch (e) { return false } }
        const remember = () => { try { localStorage.setItem(KEY, '1') } catch (e) {} }
        const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
        if (standalone || read()) return

        const text = banner.querySelector('.install-text')
        const installBtn = banner.querySelector('.install-yes')
        const laterBtn = banner.querySelector('.install-no')
        const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
        let deferred = null

        const show = () => banner.classList.remove('hidden')
        const hide = () => banner.classList.add('hidden')

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault()
            deferred = e
            show()
        })

        if (isIOS) {
            text.textContent = 'Install BRPS: tap Share, then Add to Home Screen.'
            installBtn.classList.add('hidden')
            show()
        }

        installBtn.addEventListener('click', async () => {
            if (!deferred) return
            deferred.prompt()
            try { await deferred.userChoice } catch (e) {}
            deferred = null
            remember()
            hide()
        })
        laterBtn.addEventListener('click', () => { remember(); hide() })
        window.addEventListener('appinstalled', () => { remember(); hide() })
    })()

    // Offline support (the page works without a connection once loaded).
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').catch(() => {})
        })
    }
})()
