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
    const GAME_OVER_SECONDS = 5
    const BLANK_IMAGE = './image/blank.png'

    // Player vs player timing
    const READY_STEP_MS = 700   // each step of the 3-2-1 before reels move
    const PVP_RESULT_MS = 1200  // how long a result stays up before the next round

    // Player vs player reels
    const REEL_ITEM_W = 96
    const REEL_QUEUE = 16        // moves kept in each reel's stream
    const REEL_SPEED_MIN = 2000  // pixels per second
    const REEL_SPEED_MAX = 2900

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
    }

    // "player" is the left side (You / Player 1), "computer" the right side.
    const state = { mode: 'pvc', player: 0, computer: 0, busy: false }

    const reels = []
    const timers = new Set()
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

    const later = (fn, ms) => {
        const id = setTimeout(() => {
            timers.delete(id)
            fn()
        }, ms)
        timers.add(id)
        return id
    }

    const clearTimers = () => {
        timers.forEach(id => clearTimeout(id))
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

    // ---------- Player vs computer ----------

    const playRound = playerChoice => {
        // Ignore clicks and key presses while a round is still running.
        if (state.busy) return
        state.busy = true
        setOptionsEnabled(false)

        const computerChoice = CHOICES[Math.floor(Math.random() * CHOICES.length)]

        el.playerHand.classList.add('shake')
        el.computerHand.classList.add('shake')

        later(() => {
            const result = getResult(playerChoice, computerChoice)

            if (result === 'win') state.player++
            if (result === 'lose') state.computer++

            setStatus(RESULT_TEXT.pvc[result])
            el.playerHand.src = `./image/${playerChoice}.png`
            el.computerHand.src = `./image/${computerChoice}.png`
            el.playerHand.classList.remove('shake')
            el.computerHand.classList.remove('shake')
            renderScore()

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
        const dt = Math.min(now - lastFrame, 64) / 1000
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
            later(() => setStatus(`Ready... ${count}`), step * READY_STEP_MS)
        })

        later(() => {
            setStatus('Stop the reels!')
            reels.forEach(reel => {
                reel.spinning = true
                reel.speed = REEL_SPEED_MIN + Math.random() * (REEL_SPEED_MAX - REEL_SPEED_MIN)
                reel.stopButton.disabled = false
            })
        }, 3 * READY_STEP_MS)
    }

    // Lock a reel on the move closest to the marker.
    const stopReel = reel => {
        if (!reel.spinning) return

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

        const names = NAMES[state.mode]
        el.finalScore.textContent = state.player > state.computer
            ? `${names.left} ${names.leftVerb} ${state.player} – ${state.computer}`
            : `${names.right} wins ${state.computer} – ${state.player}`

        later(showGameOver, GAME_OVER_DELAY_MS)
    }

    const showGameOver = () => {
        let remaining = GAME_OVER_SECONDS
        el.countdown.textContent = remaining
        show(el.gameOver)

        countdownTimer = setInterval(() => {
            remaining--
            el.countdown.textContent = remaining
            if (remaining === 0) returnHome()
        }, 1000)
    }

    const resetState = () => {
        state.player = 0
        state.computer = 0
        state.busy = false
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

        if (state.mode === 'pvp') {
            show(el.pvp)
            startPvpRound()
        } else {
            show(el.match)
        }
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
        hide(el.intro)
        if (state.mode === 'pvp') {
            show(el.pvp)
            startPvpRound()
        } else {
            show(el.match)
        }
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
        // Skip key-repeat and shortcuts such as Ctrl+R or Cmd+S.
        if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return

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

    setupReels()
    requestAnimationFrame(animateReels)
})()
