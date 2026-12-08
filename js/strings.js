/**
 * strings.js - every word the player reads (except item content, which is data).
 *
 * Why one file: the project is English-only today, but keeping all text here
 * means a teacher can fix wording, or someone can translate the game, without
 * touching game logic. Item names/reasons live in data/items.json (and the
 * database) because they are content you add by adding rows, not UI text.
 *
 * Placeholders look like {name}. Use t('path.to.key', { name: 'x' }).
 */

// Change this one line to rename the village everywhere.
export const VILLAGE_NAME = 'Barangay Bagong Sibol';

export const STRINGS = {
  app: {
    title: 'EcoSort',
    tagline: 'Sort the trash. Save the village!',
    loading: 'Getting the village ready...',
    loadFailed: 'Oh no! The 3D village could not load. Please refresh the page or try another browser.',
    offlineNote: 'Playing offline. Your progress is saved on this device only.'
  },

  story: {
    introTitle: '{village} needs you!',
    intro: [
      '{village} is buried in trash!',
      'The garbage collectors have one big rule: "No segregation, no collection." Nobody sorted their trash, so the truck stopped coming.',
      'You are the new Eco Ranger. Put each piece of trash in the right bin. The village will grow clean and bright again, and the truck will come back!'
    ],
    levels: {
      1: 'Every clean-up starts at home. Your yard is a mess! Sort {count} pieces of trash. Get at least {needed} right to clean your yard.',
      2: 'Your yard is sparkling! Now the market and the river bank need you. Watch out for tricky paper! Sort {count} pieces before the timer runs out. Get at least {needed} right.',
      3: 'The whole barangay is counting on you! Sort {count} pieces of trash. You have {lives} hearts and no hints. Get at least {needed} right to bring the garbage truck back!'
    },
    levelRules: {
      timer: 'Timer: {time}',
      noTimer: 'No timer. Take your time!',
      hints: 'Hints: {hints}',
      noHints: 'No hints',
      lives: 'Hearts: {lives}'
    },
    begin: 'Start sorting!'
  },

  start: {
    nicknameLabel: 'Your Eco Ranger name',
    nicknamePlaceholder: 'e.g. Ranger_Kai',
    nicknameHelp: '1 to 12 letters, numbers, spaces, _ or -. Please do not use your real name.',
    play: 'Play',
    guest: 'Play as guest',
    guestNote: 'Guests are not on the leaderboard. Progress stays on this device.',
    leaderboard: 'Leaderboard',
    howTo: 'How to play',
    welcomeBack: 'Welcome back, {name}!',
    notYou: 'Not you? Change name',
    checking: 'Checking your name...',
    errors: {
      empty: 'Type a name first, or play as a guest.',
      tooLong: 'Names can have up to 12 characters.',
      badChars: 'Use only letters, numbers, spaces, _ or -.',
      notAllowed: 'Please pick a kinder name.',
      taken: 'That name is already taken. Try another one!',
      offline: 'We could not reach the server, so you will play offline on this device.'
    }
  },

  levelSelect: {
    title: 'Choose an area',
    locked: 'Locked',
    best: 'Best: {score}',
    play: 'Play',
    needs: 'Clean Area {n} first to open this one.',
    hero: 'See your Village Hero award'
  },

  help: {
    title: 'How to play',
    lines: [
      'Walk: W A S D or the arrow keys',
      'Look around: click and drag the mouse',
      'Pick up trash: walk close and click it',
      'Sort: hold the trash and click the right bin',
      'Put back: puts the trash back where you found it',
      'Hint (H): makes the right bin glow for a few seconds',
      'Trash-pedia (Tab): everything you have learned',
      'Cards: press Enter or Space to continue',
      'Menu: Esc',
      'Optional mouse lock: turn it on in the Menu, click to lock, Esc to free the mouse'
    ],
    close: 'Got it!'
  },

  hud: {
    level: 'Level {n}',
    score: 'Score',
    streak: 'Streak',
    left: 'Left',
    time: 'Time',
    hearts: 'Hearts',
    village: 'Village',
    hint: 'Hint',
    pedia: 'Trash-pedia',
    sound: 'Sound',
    menu: 'Menu',
    soundOn: 'Sound: On',
    soundOff: 'Sound: Off'
  },

  carry: {
    holding: 'Holding',
    putBack: 'Put back'
  },

  tips: {
    walkCloser: 'Walk closer to pick it up!',
    binTooFar: 'Walk closer to the bins!',
    handsFull: 'Your hands are full! Sort it or put it back first.',
    pickFirst: 'Pick up some trash first, then ask for a hint.',
    nothingHeld: 'Pick up some trash first, then click a bin.',
    noHintsLeft: 'No hints left in this area.',
    hintsOff: 'No hints in this area. You can do it!',
    hintShown: 'Look for the glowing bin!',
    edge: 'That is the edge of today\'s clean-up zone. The rest of the village opens soon!',
    edgeFinal: 'That is the edge of the barangay. All the trash is inside the fence!',
    putBack: 'Put back. Take another look!',
    aimBin: 'Put it in the {color} bin?',
    lockOn: 'Mouse lock is on. Click the village to lock the mouse. Aim with the circle. Press Esc to free the mouse.',
    lockOff: 'Mouse lock is off. Drag the mouse to look around.',
    lockBlocked: 'Mouse lock is not allowed here, so we switched back to dragging to look.',
    tooFarSuffix: '(walk closer)',
    pickUp: 'Click to pick up'
  },

  feedback: {
    correct: 'Correct!',
    wrong: 'Not quite!',
    goesIn: 'It goes in the {color} bin: {bin}',
    youChose: 'You chose the {color} bin.',
    why: 'Why?',
    funFact: 'Fun fact',
    source: 'Source',
    safety: 'Ask an adult to handle it.',
    points: '+{points} points',
    pointsDetail: '{base} + {bonus} speed bonus, x{combo} combo',
    pointsHinted: '{base} points, x{combo} combo (no speed bonus after a hint)',
    noPoints: '0 points. Your streak starts again.',
    heartLost: 'You lost a heart.',
    continue: 'Continue',
    continueHint: 'Enter or Space'
  },

  basis: {
    denr_draft: 'DENR draft order',
    common_practice: 'Common practice (not listed in the draft order)'
  },

  report: {
    passed: 'Area cleaned!',
    failed: 'Not clean yet',
    accuracy: 'Accuracy',
    score: 'Score',
    correct: 'Correct',
    needed: 'You needed {needed} of {total} correct.',
    best: 'Best score here: {best}',
    newBest: 'New best score!',
    endReasons: {
      cleared: '',
      'no-chance': 'Too many mix-ups to pass this time, so we stopped early. Let\'s learn and try again!',
      'time-up': 'Time is up!',
      lives: 'You ran out of hearts.'
    },
    wrongTitle: 'Let\'s learn from these',
    wrongLine: 'You chose {chosen}. It goes in {correct}.',
    missedTitle: 'You did not get to these',
    missedLine: 'It goes in {correct}.',
    allCorrect: 'You sorted everything correctly. Amazing!',
    next: 'Next area',
    retry: 'Try again',
    menu: 'Main menu',
    saving: 'Saving your score...',
    saved: 'Score saved to the leaderboard!',
    savedLocal: 'Saved on this device.',
    saveFailed: 'Could not reach the server. Saved on this device instead.',
    hero: 'Bring the truck back!'
  },

  pedia: {
    title: 'Trash-pedia',
    count: '{found} of {total} discovered',
    binCount: '{found} of {total}',
    locked: '???',
    lockedHint: 'Sort it once to unlock it.',
    holding: 'You are holding some trash. Sort it first, then its page will show up here!',
    fact: 'Fun fact:',
    close: 'Close',
    separateTitle: 'Handled separately',
    separateIntro: 'These do not go in the four game bins. Good to know:',
    separate: {
      healthcare: {
        name: 'Household health care waste',
        color: 'YELLOW',
        text: 'The draft order requires its own YELLOW bin. Grown-ups handle it, never kids.'
      },
      bulky: {
        name: 'Bulky waste',
        color: 'NONE',
        text: 'Big things like old furniture and cabinets are collected separately.'
      },
      construction: {
        name: 'Construction waste',
        color: 'NONE',
        text: 'Rubble and scraps from building or fixing houses follow separate rules.'
      }
    }
  },

  hero: {
    eyebrow: 'All 3 areas cleaned!',
    title: 'Village Hero!',
    story: 'The garbage truck is back! {village} is clean and bright again, because you sorted the trash the right way.',
    totalScore: 'Total score',
    accuracy: 'Overall accuracy',
    accuracyNote: 'All your sorting, retries included',
    discovered: 'Trash-pedia',
    mixedUp: 'You mixed up this bin most',
    mixedLine: '{color} bin ({bin}): {count} mix-ups',
    perfect: 'Perfect sorter! You never mixed up a bin.',
    tips: {
      biodegradable: 'Remember: food scraps, leaves, twigs and soiled or wet paper go in GREEN.',
      recyclable: 'Remember: only CLEAN and DRY plastic, paper, metal and glass go in BLUE.',
      residual: 'Remember: wrappers, styrofoam and broken ceramic go in BLACK.',
      hazardous: 'Remember: batteries, paint, pesticides, broken lamps and old phones go in RED. Ask an adult!'
    },
    pedia: 'Open Trash-pedia',
    leaderboard: 'Leaderboard',
    again: 'Play again',
    menu: 'Main menu'
  },

  menu: {
    title: 'Paused',
    resume: 'Resume',
    restart: 'Restart this area',
    help: 'How to play',
    leaderboard: 'Leaderboard',
    quit: 'Main menu',
    mouseLockOn: 'Mouse lock: On',
    mouseLockOff: 'Mouse lock: Off'
  },

  leaderboard: {
    title: 'Top Eco Rangers',
    loading: 'Loading...',
    empty: 'No scores yet. Be the first!',
    offline: 'The leaderboard is offline right now.',
    rank: '#',
    name: 'Name',
    total: 'Total',
    cleared: 'Areas',
    close: 'Close'
  },

  bins: {
    biodegradable: {
      name: 'Biodegradable',
      color: 'GREEN',
      sign: ['Fruit and veggie scraps', 'Leaves and twigs', 'Wood', 'Soiled or wet paper'],
      rule: 'Things from plants and food, plus soiled or wet paper, go in GREEN.'
    },
    recyclable: {
      name: 'Recyclable',
      color: 'BLUE',
      sign: ['Clean plastic', 'Clean, dry paper', 'Cans and metal', 'Glass'],
      rule: 'Clean, dry plastic, paper, metal and glass go in BLUE.'
    },
    residual: {
      name: 'Residual',
      color: 'BLACK',
      sign: ['Wrappers', 'Styrofoam', 'Broken ceramic', 'Things with no more use'],
      rule: 'Things that cannot rot and cannot be recycled go in BLACK.'
    },
    hazardous: {
      name: 'Toxic and Hazardous',
      color: 'RED',
      sign: ['Batteries', 'Paint and thinner', 'Pesticides', 'Broken lamps, old phones'],
      rule: 'Things that can hurt people or nature go in RED. Always ask an adult!'
    }
  },

  signs: {
    footer: 'Colors from DENR draft order',
    store: 'Sari-Sari Store',
    hall: 'Barangay Hall',
    welcome: 'Welcome to {village}!',
    rule: 'No segregation, no collection!',
    truck: 'Segregated Collection'
  },

  source: {
    short: 'Bin colors and examples: DENR draft Administrative Order on mandatory waste segregation-at-source (Series of 2014, unsigned draft). The draft recommends these colors.'
  }
};

/**
 * Look up a string by dotted path and fill in {placeholders}.
 * Returns arrays as-is (each entry filled in) so lists like help.lines work.
 * {village} is always available so story text never hard-codes the name.
 */
export function t(path, vars = {}) {
  const value = path.split('.').reduce((node, key) => (node == null ? node : node[key]), STRINGS);
  if (value == null) {
    // Showing the key (instead of crashing) makes missing text easy to spot.
    console.warn(`[strings] Missing text for "${path}"`);
    return path;
  }
  const allVars = { village: VILLAGE_NAME, ...vars };
  const fill = (s) => (typeof s === 'string'
    ? s.replace(/\{(\w+)\}/g, (match, name) => (name in allVars ? String(allVars[name]) : match))
    : s);
  return Array.isArray(value) ? value.map(fill) : fill(value);
}
