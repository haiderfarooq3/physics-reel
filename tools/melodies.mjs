// Public-domain melodies, written out note by note for this kit (no recordings, no MIDI files, no modern arrangements).
// Format: NOTE/BEATS separated by spaces, bar lines '|' are ignored, R = rest. Octave 4 = middle C octave (C4 = MIDI 60).
// Only add tunes whose composer died more than 100 years ago, or traditional tunes. Never modern songs or TV/anime themes.
export const TUNES = {
  'jingle-bells': {
    title: 'Jingle Bells (chorus)', by: 'James Lord Pierpont (1822-1893), published 1857', bpm: 120, key: 'C', root: 48,
    notes: `E4/1 E4/1 E4/2 | E4/1 E4/1 E4/2 | E4/1 G4/1 C4/1.5 D4/0.5 | E4/4 |
            F4/1 F4/1 F4/1.5 F4/0.5 | F4/1 E4/1 E4/1 E4/0.5 E4/0.5 | E4/1 D4/1 D4/1 E4/1 | D4/2 G4/2 |
            E4/1 E4/1 E4/2 | E4/1 E4/1 E4/2 | E4/1 G4/1 C4/1.5 D4/0.5 | E4/4 |
            F4/1 F4/1 F4/1 F4/1 | F4/1 E4/1 E4/1 E4/0.5 E4/0.5 | G4/1 G4/1 F4/1 D4/1 | C4/4`,
  },
  'deck-the-halls': {
    title: 'Deck the Halls', by: 'traditional Welsh melody (Nos Galan, 16th century)', bpm: 116, key: 'C', root: 48,
    notes: `G4/1.5 F4/0.5 E4/1 D4/1 | C4/1 D4/1 E4/1 C4/1 | D4/0.5 E4/0.5 F4/0.5 D4/0.5 E4/1.5 D4/0.5 | C4/1 B3/1 C4/2 |
            G4/1.5 F4/0.5 E4/1 D4/1 | C4/1 D4/1 E4/1 C4/1 | D4/0.5 E4/0.5 F4/0.5 D4/0.5 E4/1.5 D4/0.5 | C4/1 B3/1 C4/2 |
            D4/1.5 E4/0.5 F4/1 D4/1 | E4/1.5 F4/0.5 G4/1 D4/1 | E4/0.5 F#4/0.5 G4/1 A4/0.5 B4/0.5 C5/1 | B4/1 A4/1 G4/2 |
            G4/1.5 F4/0.5 E4/1 D4/1 | C4/1 D4/1 E4/1 C4/1 | A4/0.5 A4/0.5 A4/0.5 A4/0.5 G4/1.5 F4/0.5 | E4/1 D4/1 C4/2`,
  },
  'mountain-king': {
    title: 'In the Hall of the Mountain King', by: 'Edvard Grieg (1843-1907), Peer Gynt, 1875', bpm: 112, key: 'Bm', root: 47,
    notes: `B3/0.5 C#4/0.5 D4/0.5 E4/0.5 | F#4/0.5 D4/0.5 F#4/1 | F4/0.5 C#4/0.5 F4/1 | E4/0.5 C4/0.5 E4/1 |
            B3/0.5 C#4/0.5 D4/0.5 E4/0.5 | F#4/0.5 D4/0.5 F#4/0.5 B4/0.5 | A4/0.5 F#4/0.5 D4/0.5 F#4/0.5 | A4/2 |
            B3/0.5 C#4/0.5 D4/0.5 E4/0.5 | F#4/0.5 D4/0.5 F#4/1 | F4/0.5 C#4/0.5 F4/1 | E4/0.5 C4/0.5 E4/1 |
            B3/0.5 C#4/0.5 D4/0.5 E4/0.5 | F#4/0.5 D4/0.5 F#4/0.5 B4/0.5 | A4/0.5 F#4/0.5 D4/0.5 F#4/0.5 | B3/2 |
            F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 | C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 | C#5/0.5 A#4/0.5 C#5/1 |
            F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 | C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 | C#5/2`,
    pulse: [47, 54],
  },
  'mountain-king-march': {
    title: 'In the Hall of the Mountain King (the theme as it is scored, two phrases, an octave higher every time it comes back)', by: 'Edvard Grieg (1843-1907), Peer Gynt, 1875', bpm: 138, key: 'Bm', root: 47,
    notes: `B3/0.5 C#4/0.5 D4/0.5 E4/0.5 F#4/0.5 D4/0.5 F#4/1 | E#4/0.5 C#4/0.5 E#4/1 E4/0.5 C4/0.5 E4/1 | B3/0.5 C#4/0.5 D4/0.5 E4/0.5 F#4/0.5 D4/0.5 F#4/0.5 B4/0.5 | A4/0.5 F#4/0.5 D4/0.5 F#4/0.5 A4/1 R/1 |
            B3/0.5 C#4/0.5 D4/0.5 E4/0.5 F#4/0.5 D4/0.5 F#4/1 | E#4/0.5 C#4/0.5 E#4/1 E4/0.5 C4/0.5 E4/1 | B3/0.5 C#4/0.5 D4/0.5 E4/0.5 F#4/0.5 D4/0.5 F#4/0.5 B4/0.5 | A4/0.5 F#4/0.5 D4/0.5 F#4/0.5 A4/1 R/1 |
            F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 C#5/0.5 A#4/0.5 C#5/1 | F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 C#5/1 R/1 |
            F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 C#5/0.5 A#4/0.5 C#5/1 | F#4/0.5 G#4/0.5 A#4/0.5 B4/0.5 C#5/0.5 A#4/0.5 C#5/1 | D5/0.5 A#4/0.5 D5/1 C#5/1 R/1 |
            B4/0.5 C#5/0.5 D5/0.5 E5/0.5 F#5/0.5 D5/0.5 F#5/1 | E#5/0.5 C#5/0.5 E#5/1 E5/0.5 C5/0.5 E5/1 | B4/0.5 C#5/0.5 D5/0.5 E5/0.5 F#5/0.5 D5/0.5 F#5/0.5 B5/0.5 | A5/0.5 F#5/0.5 D5/0.5 F#5/0.5 A5/1 R/1 |
            B4/0.5 C#5/0.5 D5/0.5 E5/0.5 F#5/0.5 D5/0.5 F#5/1 | E#5/0.5 C#5/0.5 E#5/1 E5/0.5 C5/0.5 E5/1 | B4/0.5 C#5/0.5 D5/0.5 E5/0.5 F#5/0.5 D5/0.5 F#5/0.5 B5/0.5 | A5/0.5 F#5/0.5 D5/0.5 F#5/0.5 A5/1 R/1 |
            F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/0.5 A#5/0.5 C#6/1 | F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/1 R/1 |
            F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/0.5 A#5/0.5 C#6/1 | F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/1 R/1 |
            B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/1 | E#6/0.5 C#6/0.5 E#6/1 E6/0.5 C6/0.5 E6/1 | B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/0.5 B6/0.5 | A6/0.5 F#6/0.5 D6/0.5 F#6/0.5 A6/1 R/1 |
            B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/1 | E#6/0.5 C#6/0.5 E#6/1 E6/0.5 C6/0.5 E6/1 | B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/0.5 B6/0.5 | A6/0.5 F#6/0.5 D6/0.5 F#6/0.5 A6/1 R/1 |
            F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/0.5 A#5/0.5 C#6/1 | F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/1 R/1 |
            F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/0.5 A#5/0.5 C#6/1 | F#5/0.5 G#5/0.5 A#5/0.5 B5/0.5 C#6/0.5 A#5/0.5 C#6/1 | D6/0.5 A#5/0.5 D6/1 C#6/1 R/1 |
            B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/1 | E#6/0.5 C#6/0.5 E#6/1 E6/0.5 C6/0.5 E6/1 | B5/0.5 C#6/0.5 D6/0.5 E6/0.5 F#6/0.5 D6/0.5 F#6/0.5 B6/0.5 | A6/0.5 F#6/0.5 D6/0.5 F#6/0.5 A6/1 R/1`,
    pulse: [47, 54],
  },
  'fur-elise': {
    title: 'F\u00fcr Elise (opening)', by: 'Ludwig van Beethoven (1770-1827), WoO 59, 1810', bpm: 66, key: 'Am', root: 45,
    notes: `E5/0.25 D#5/0.25 | E5/0.25 D#5/0.25 E5/0.25 B4/0.25 D5/0.25 C5/0.25 | A4/0.5 R/0.25 C4/0.25 E4/0.25 A4/0.25 | B4/0.5 R/0.25 E4/0.25 G#4/0.25 B4/0.25 | C5/0.5 R/0.25 E4/0.25 E5/0.25 D#5/0.25 |
            E5/0.25 D#5/0.25 E5/0.25 B4/0.25 D5/0.25 C5/0.25 | A4/0.5 R/0.25 C4/0.25 E4/0.25 A4/0.25 | B4/0.5 R/0.25 E4/0.25 C5/0.25 B4/0.25 | A4/0.5 R/0.25 B4/0.25 C5/0.25 D5/0.25 |
            E5/0.75 G4/0.25 F5/0.25 E5/0.25 | D5/0.75 F4/0.25 E5/0.25 D5/0.25 | C5/0.75 E4/0.25 D5/0.25 C5/0.25 | B4/1`,
    pulse: [45, 52],
  },
  'entertainer': {
    title: 'The Entertainer (opening strain)', by: 'Scott Joplin (1868-1917), published 1902', bpm: 96, key: 'C', root: 48,
    notes: `D5/0.25 D#5/0.25 | E5/0.25 C6/0.5 E5/0.25 C6/0.5 E5/0.25 C6/1.25 |
            C6/0.25 D6/0.25 D#6/0.25 E6/0.25 C6/0.25 D6/0.25 E6/0.5 B5/0.25 D6/0.5 C6/1.25 |
            D5/0.25 D#5/0.25 | E5/0.25 C6/0.5 E5/0.25 C6/0.5 E5/0.25 C6/1.25 |
            A5/0.25 G5/0.25 F#5/0.25 A5/0.25 C6/0.25 E6/0.5 D6/0.25 C6/0.25 A5/0.25 D6/1.25 |
            D5/0.25 D#5/0.25 | E5/0.25 C6/0.5 E5/0.25 C6/0.5 E5/0.25 C6/1.25 |
            C6/0.25 D6/0.25 D#6/0.25 E6/0.25 C6/0.25 D6/0.25 E6/0.5 B5/0.25 D6/0.5 C6/1.25 |
            C6/0.25 D6/0.25 E6/0.25 C6/0.25 D6/0.25 E6/0.5 C6/0.25 D6/0.25 C6/0.25 E6/0.25 C6/0.25 D6/0.25 E6/0.5 |
            C6/0.25 D6/0.25 C6/0.25 E6/0.25 C6/0.25 D6/0.25 E6/0.5 B5/0.25 D6/0.5 C6/1.5 R/0.5`,
    pulse: [36, 43],
  },
  'ode-to-joy': {
    title: 'Ode to Joy', by: 'Ludwig van Beethoven (1770-1827), Symphony No. 9, 1824', bpm: 112, key: 'C', root: 48,
    notes: `E4/1 E4/1 F4/1 G4/1 | G4/1 F4/1 E4/1 D4/1 | C4/1 C4/1 D4/1 E4/1 | E4/1.5 D4/0.5 D4/2 |
            E4/1 E4/1 F4/1 G4/1 | G4/1 F4/1 E4/1 D4/1 | C4/1 C4/1 D4/1 E4/1 | D4/1.5 C4/0.5 C4/2 |
            D4/1 D4/1 E4/1 C4/1 | D4/1 E4/0.5 F4/0.5 E4/1 C4/1 | D4/1 E4/0.5 F4/0.5 E4/1 D4/1 | C4/1 D4/1 G3/2 |
            E4/1 E4/1 F4/1 G4/1 | G4/1 F4/1 E4/1 D4/1 | C4/1 C4/1 D4/1 E4/1 | D4/1.5 C4/0.5 C4/2`,
  },
  'turkish-march': {
    title: 'Rondo alla Turca (opening)', by: 'Wolfgang Amadeus Mozart (1756-1791), Piano Sonata K. 331, 1783', bpm: 120, key: 'Am', root: 45,
    notes: `B4/0.25 A4/0.25 G#4/0.25 A4/0.25 | C5/1 | D5/0.25 C5/0.25 B4/0.25 C5/0.25 | E5/1 |
            F5/0.25 E5/0.25 D#5/0.25 E5/0.25 B5/0.25 A5/0.25 G#5/0.25 A5/0.25 | B5/0.25 A5/0.25 G#5/0.25 A5/0.25 C6/1 |
            A5/0.5 C6/0.5 | B5/0.5 A5/0.5 G5/0.5 A5/0.5 | B5/0.5 A5/0.5 G5/0.5 A5/0.5 | B5/0.5 A5/0.5 G5/0.5 F#5/0.5 | E5/1`,
  },
  'twinkle': {
    title: 'Twinkle, Twinkle, Little Star', by: 'traditional French melody (Ah! vous dirai-je, maman, 1761)', bpm: 100, key: 'C', root: 48,
    notes: `C4/1 C4/1 G4/1 G4/1 | A4/1 A4/1 G4/2 | F4/1 F4/1 E4/1 E4/1 | D4/1 D4/1 C4/2 |
            G4/1 G4/1 F4/1 F4/1 | E4/1 E4/1 D4/2 | G4/1 G4/1 F4/1 F4/1 | E4/1 E4/1 D4/2 |
            C4/1 C4/1 G4/1 G4/1 | A4/1 A4/1 G4/2 | F4/1 F4/1 E4/1 E4/1 | D4/1 D4/1 C4/2`,
  },
  'greensleeves': {
    title: 'Greensleeves', by: 'traditional English melody (16th century)', bpm: 150, key: 'Am', root: 45,
    notes: `A4/1 | C5/2 D5/1 | E5/1.5 F5/0.5 E5/1 | D5/2 B4/1 | G4/1.5 A4/0.5 B4/1 | C5/2 A4/1 | A4/1.5 G#4/0.5 A4/1 | B4/2 G#4/1 | E4/2 A4/1 |
            C5/2 D5/1 | E5/1.5 F5/0.5 E5/1 | D5/2 B4/1 | G4/1.5 A4/0.5 B4/1 | C5/1.5 B4/0.5 A4/1 | G#4/1.5 F#4/0.5 G#4/1 | A4/3`,
  },
  'can-can': {
    title: 'Can-Can (Infernal Galop)', by: 'Jacques Offenbach (1819-1880), Orpheus in the Underworld, 1858', bpm: 150, key: 'C', root: 48,
    notes: `C4/2 D4/0.5 F4/0.5 E4/0.5 D4/0.5 | G4/1 G4/1 G4/0.5 A4/0.5 E4/0.5 F4/0.5 | D4/1 D4/1 D4/0.5 F4/0.5 E4/0.5 D4/0.5 | C4/0.5 C5/0.5 B4/0.5 A4/0.5 G4/0.5 F4/0.5 E4/0.5 D4/0.5 |
            C4/2 D4/0.5 F4/0.5 E4/0.5 D4/0.5 | G4/1 G4/1 G4/0.5 A4/0.5 E4/0.5 F4/0.5 | D4/1 D4/1 D4/0.5 F4/0.5 E4/0.5 D4/0.5 | C4/0.5 G4/0.5 D4/0.5 E4/0.5 C4/1 R/1`,
    pulse: [36, 43],
  },
  'canon': {
    title: 'Canon in D (first entries)', by: 'Johann Pachelbel (1653-1706)', bpm: 60, key: 'D', root: 50,
    notes: `F#5/2 E5/2 D5/2 C#5/2 | B4/2 A4/2 B4/2 C#5/2 | D5/2 C#5/2 B4/2 A4/2 | G4/2 F#4/2 G4/2 E4/2`,
    bass: `D3/2 A2/2 B2/2 F#2/2 | G2/2 D2/2 G2/2 A2/2`,
  },
  'prelude-in-c': {
    title: 'Prelude in C major, BWV 846 (bars 1 to 19, each figure once)', by: 'Johann Sebastian Bach (1685-1750), The Well-Tempered Clavier, 1722', bpm: 66, key: 'C', root: 48,
    // all notes are equally long, 8 per chord: good for a run whose hits come evenly and get out of step
    notes: `C4/0.25 E4/0.25 G4/0.25 C5/0.25 E5/0.25 G4/0.25 C5/0.25 E5/0.25 | C4/0.25 D4/0.25 A4/0.25 D5/0.25 F5/0.25 A4/0.25 D5/0.25 F5/0.25 |
            B3/0.25 D4/0.25 G4/0.25 D5/0.25 F5/0.25 G4/0.25 D5/0.25 F5/0.25 | C4/0.25 E4/0.25 G4/0.25 C5/0.25 E5/0.25 G4/0.25 C5/0.25 E5/0.25 |
            C4/0.25 E4/0.25 A4/0.25 E5/0.25 A5/0.25 A4/0.25 E5/0.25 A5/0.25 | C4/0.25 D4/0.25 F#4/0.25 A4/0.25 D5/0.25 F#4/0.25 A4/0.25 D5/0.25 |
            B3/0.25 D4/0.25 G4/0.25 D5/0.25 G5/0.25 G4/0.25 D5/0.25 G5/0.25 | B3/0.25 C4/0.25 E4/0.25 G4/0.25 C5/0.25 E4/0.25 G4/0.25 C5/0.25 |
            A3/0.25 C4/0.25 E4/0.25 G4/0.25 C5/0.25 E4/0.25 G4/0.25 C5/0.25 | D3/0.25 A3/0.25 D4/0.25 F#4/0.25 C5/0.25 D4/0.25 F#4/0.25 C5/0.25 |
            G3/0.25 B3/0.25 D4/0.25 G4/0.25 B4/0.25 D4/0.25 G4/0.25 B4/0.25 | G3/0.25 Bb3/0.25 E4/0.25 G4/0.25 C#5/0.25 E4/0.25 G4/0.25 C#5/0.25 |
            F3/0.25 A3/0.25 D4/0.25 A4/0.25 D5/0.25 D4/0.25 A4/0.25 D5/0.25 | F3/0.25 Ab3/0.25 D4/0.25 F4/0.25 B4/0.25 D4/0.25 F4/0.25 B4/0.25 |
            E3/0.25 G3/0.25 C4/0.25 G4/0.25 C5/0.25 C4/0.25 G4/0.25 C5/0.25 | E3/0.25 F3/0.25 A3/0.25 C4/0.25 F4/0.25 A3/0.25 C4/0.25 F4/0.25 |
            D3/0.25 F3/0.25 A3/0.25 C4/0.25 F4/0.25 A3/0.25 C4/0.25 F4/0.25 | G2/0.25 D3/0.25 G3/0.25 B3/0.25 F4/0.25 G3/0.25 B3/0.25 F4/0.25 |
            C3/0.25 E3/0.25 G3/0.25 C4/0.25 E4/0.25 G3/0.25 C4/0.25 E4/0.25`,
  },
  'william-tell': {
    title: 'William Tell Overture, the gallop of the finale (first theme twice, second theme, end of the first)', by: 'Gioachino Rossini (1792-1868), 1829', bpm: 152, key: 'C', root: 48,
    // from the violin part of the score, moved from E to C. It starts on the note it ends on, so 56 beats go round without a gap;
    // the pulse has one bass note per beat and follows the chords
    notes: `C5/0.5 G4/0.25 G4/0.25 | G4/0.5 G4/0.25 G4/0.25 G4/0.5 G4/0.25 G4/0.25 | C5/0.5 D5/0.5 E5/0.5 G4/0.25 G4/0.25 | G4/0.5 G4/0.25 G4/0.25 C5/0.5 E5/0.25 E5/0.25 | D5/0.5 B4/0.5 G4/0.5 G4/0.25 G4/0.25 |
            G4/0.5 G4/0.25 G4/0.25 G4/0.5 G4/0.25 G4/0.25 | C5/0.5 D5/0.5 E5/0.5 C5/0.25 E5/0.25 | G5/1.25 F5/0.25 E5/0.25 D5/0.25 | C5/0.5 E5/0.5 C5/0.5 G4/0.25 G4/0.25 |
            G4/0.5 G4/0.25 G4/0.25 G4/0.5 G4/0.25 G4/0.25 | C5/0.5 D5/0.5 E5/0.5 G4/0.25 G4/0.25 | G4/0.5 G4/0.25 G4/0.25 C5/0.5 E5/0.25 E5/0.25 | D5/0.5 B4/0.5 G4/0.5 G4/0.25 G4/0.25 |
            G4/0.5 G4/0.25 G4/0.25 G4/0.5 G4/0.25 G4/0.25 | C5/0.5 D5/0.5 E5/0.5 C5/0.25 E5/0.25 | G5/1.25 F5/0.25 E5/0.25 D5/0.25 | C5/0.5 E5/0.5 C5/0.5 E5/0.25 E5/0.25 |
            E5/0.5 E5/0.25 E5/0.25 E5/0.5 E5/0.25 E5/0.25 | E5/0.5 A5/0.5 E5/0.5 A5/0.5 | E5/0.5 A5/0.5 E5/0.5 D5/0.5 | C5/0.5 B4/0.5 A4/0.5 E5/0.25 E5/0.25 |
            E5/0.5 E5/0.25 E5/0.25 E5/0.5 E5/0.25 E5/0.25 | E5/0.5 A5/0.5 E5/0.5 A5/0.5 | E5/0.5 A5/0.5 G5/0.5 F#5/0.5 | G5/0.5 F#5/0.5 G5/0.5 G4/0.25 G4/0.25 |
            G4/0.5 G4/0.25 G4/0.25 G4/0.5 G4/0.25 G4/0.25 | C5/0.5 D5/0.5 E5/0.5 C5/0.25 E5/0.25 | G5/1.25 F5/0.25 E5/0.25 D5/0.25 | C5/0.5 E5/0.5`,
    pulse: [48, 48, 43, 48, 43, 48, 43, 43, 50, 48, 43, 48, 43, 43, 50, 48, 43, 48, 43, 48, 43, 48, 43, 43, 50, 48, 43, 48, 43, 43, 50, 48, 43,
      45, 52, 45, 52, 45, 40, 45, 52, 45, 52, 45, 52, 45, 50, 43, 50, 48, 43, 48, 43, 43, 50, 48],
  },
  'jolly-good-fellow': {
    title: "For He's a Jolly Good Fellow (the French tune is Malbrough s'en va-t-en guerre)", by: 'traditional French melody, 18th century', bpm: 324, key: 'C', root: 48,
    // 6/8, written in eighths: 324 of them a minute are 108 beats. An upbeat, the verse (8 bars, notes 2 to 31), "and so say all of us" (4 bars).
    // The pulse has one note per eighth, bass then twice the chord, so it goes oom-pah-pah
    notes: `C4/1 | E4/2 E4/1 E4/1 D4/1 E4/1 | F4/3 E4/2 E4/1 | D4/2 D4/1 D4/1 C4/1 D4/1 | E4/3 C4/2 C4/1 |
            E4/2 E4/1 E4/1 D4/1 E4/1 | F4/3 A4/2 A4/1 | G4/1 G4/1 G4/1 F4/2 D4/1 | C4/5 G4/1 |
            G4/2 E4/1 A4/2 A4/1 | G4/3 G4/2 G4/1 | G4/2 E4/1 A4/2 A4/1 | G4/3 G4/2`,
    pulse: [65, 48, 64, 67, 43, 64, 67, 41, 65, 69, 48, 64, 67, 43, 59, 65, 50, 59, 65, 48, 64, 67, 43, 64, 67,
      48, 64, 67, 46, 64, 67, 45, 65, 69, 41, 65, 69, 43, 64, 67, 43, 59, 65, 48, 64, 67, 43, 64, 67,
      48, 64, 67, 41, 65, 69, 48, 64, 67, 43, 64, 67, 48, 64, 67, 41, 65, 69, 48, 64, 67, 43, 59],
  },
  'bumblebee': {
    title: 'Flight of the Bumblebee (opening)', by: 'Nikolai Rimsky-Korsakov (1844-1908), The Tale of Tsar Saltan, 1900', bpm: 144, key: 'Am', root: 45,
    // bars 1 to 22 of the piano reduction printed in 1900, then the main part once more an octave higher, the way it comes back later in the piece
    notes: `E6/0.25 D#6/0.25 D6/0.25 C#6/0.25 D6/0.25 C#6/0.25 C6/0.25 B5/0.25 | C6/0.25 B5/0.25 A#5/0.25 A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 F5/0.25 |
            E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 D5/0.25 C#5/0.25 C5/0.25 B4/0.25 | C5/0.25 B4/0.25 A#4/0.25 A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 F4/0.25 |
            E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 D4/0.25 C#4/0.25 C4/0.25 B3/0.25 | E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 D4/0.25 C#4/0.25 C4/0.25 B3/0.25 |
            E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 C4/0.25 F4/0.25 E4/0.25 D#4/0.25 | E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 C4/0.25 C#4/0.25 D4/0.25 D#4/0.25 |
            E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 C4/0.25 F4/0.25 E4/0.25 D#4/0.25 | E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 C4/0.25 C#4/0.25 D4/0.25 D#4/0.25 |
            E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 D4/0.25 C#4/0.25 C4/0.25 B3/0.25 | C4/0.25 C#4/0.25 D4/0.25 D#4/0.25 E4/0.25 F4/0.25 E4/0.25 D#4/0.25 |
            E4/0.25 D#4/0.25 D4/0.25 C#4/0.25 D4/0.25 C#4/0.25 C4/0.25 B3/0.25 | C4/0.25 C#4/0.25 D4/0.25 D#4/0.25 E4/0.25 F#4/0.25 G4/0.25 G#4/0.25 |
            A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 F4/0.25 A#4/0.25 A4/0.25 G#4/0.25 | A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 F4/0.25 F#4/0.25 G4/0.25 G#4/0.25 |
            A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 F4/0.25 A#4/0.25 A4/0.25 G#4/0.25 | A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 F4/0.25 F#4/0.25 G4/0.25 G#4/0.25 |
            A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 G4/0.25 F#4/0.25 F4/0.25 E4/0.25 | F4/0.25 F#4/0.25 G4/0.25 G#4/0.25 A4/0.25 A#4/0.25 A4/0.25 G#4/0.25 |
            A4/0.25 G#4/0.25 G4/0.25 F#4/0.25 G4/0.25 F#4/0.25 F4/0.25 E4/0.25 | F4/0.25 F#4/0.25 G4/0.25 G#4/0.25 A4/0.25 A#4/0.25 A4/0.25 G#4/0.25 |
            E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 C5/0.25 F5/0.25 E5/0.25 D#5/0.25 | E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 C5/0.25 C#5/0.25 D5/0.25 D#5/0.25 |
            E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 C5/0.25 F5/0.25 E5/0.25 D#5/0.25 | E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 C5/0.25 C#5/0.25 D5/0.25 D#5/0.25 |
            E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 D5/0.25 C#5/0.25 C5/0.25 B4/0.25 | C5/0.25 C#5/0.25 D5/0.25 D#5/0.25 E5/0.25 F5/0.25 E5/0.25 D#5/0.25 |
            E5/0.25 D#5/0.25 D5/0.25 C#5/0.25 D5/0.25 C#5/0.25 C5/0.25 B4/0.25 | C5/0.25 C#5/0.25 D5/0.25 D#5/0.25 E5/0.25 F#5/0.25 G5/0.25 G#5/0.25 |
            A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 F5/0.25 A#5/0.25 A5/0.25 G#5/0.25 | A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 F5/0.25 F#5/0.25 G5/0.25 G#5/0.25 |
            A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 F5/0.25 A#5/0.25 A5/0.25 G#5/0.25 | A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 F5/0.25 F#5/0.25 G5/0.25 G#5/0.25 |
            A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 G5/0.25 F#5/0.25 F5/0.25 E5/0.25 | F5/0.25 F#5/0.25 G5/0.25 G#5/0.25 A5/0.25 A#5/0.25 A5/0.25 G#5/0.25 |
            A5/0.25 G#5/0.25 G5/0.25 F#5/0.25 G5/0.25 F#5/0.25 F5/0.25 E5/0.25 | F5/0.25 F#5/0.25 G5/0.25 G#5/0.25 A5/0.25 A#5/0.25 A5/0.25 G#5/0.25`,
    pulse: [45, 52],
  },
  'sailors-hornpipe': {
    title: "The Sailor's Hornpipe (The College Hornpipe)", by: 'traditional, 18th century', bpm: 226, key: 'G', root: 43,
    // both halves, four beats a bar, each half with its two pick-up notes in front
    notes: `G5/0.5 F#5/0.5 | G5/1 G4/1 G4/1 D5/0.5 C5/0.5 | B4/0.5 D5/0.5 G5/0.5 F#5/0.5 G5/0.5 B5/0.5 A5/0.5 G5/0.5 | A5/1 A4/1 A4/1 A5/0.5 G5/0.5 | F#5/0.5 E5/0.5 D5/0.5 C#5/0.5 D5/1 E5/0.5 F#5/0.5 |
            G5/0.5 F#5/0.5 E5/0.5 D5/0.5 E5/0.5 D5/0.5 C5/0.5 B4/0.5 | C5/0.5 B4/0.5 A4/0.5 G4/0.5 G4/0.5 F#4/0.5 E4/0.5 D4/0.5 | E4/0.5 G4/0.5 F#4/0.5 A4/0.5 G4/0.5 B4/0.5 A4/0.5 C5/0.5 | B4/1 G4/1 G4/1 D5/0.5 C5/0.5 |
            B4/0.5 D5/0.5 G5/0.5 D5/0.5 B4/0.5 D5/0.5 G5/0.5 D5/0.5 | E5/1 C5/1 C5/1 E5/0.5 D5/0.5 | C#5/0.5 E5/0.5 A5/0.5 E5/0.5 C#5/0.5 E5/0.5 A5/0.5 E5/0.5 | F#5/1 D5/1 D5/1 E5/0.5 F#5/0.5 |
            G5/0.5 F#5/0.5 E5/0.5 D5/0.5 E5/0.5 D5/0.5 C5/0.5 B4/0.5 | C5/0.5 B4/0.5 A4/0.5 G4/0.5 G4/0.5 F#4/0.5 E4/0.5 D4/0.5 | E4/0.5 G4/0.5 F#4/0.5 A4/0.5 G4/0.5 B4/0.5 A4/0.5 C5/0.5 | B4/1 G4/1 G4/1`,
    pulse: [43, 50],
  },
};

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
// -> [{ midi | null (rest), beats, at (beat offset) }]
export function parse(str) {
  const out = []; let at = 0;
  for (const tok of str.split(/[\s|]+/).filter(Boolean)) {
    const [n, b] = tok.split('/'); const beats = Number(b || 1);
    out.push({ midi: n === 'R' ? null : midi(n), beats, at }); at += beats;
  }
  return out;
}
// The notes a run plays, one per event. order: [[1, 52], [40, 52]] plays those notes of the tune in that order (counted
// from 1), so a run with a known number of hits can end on the home note. A rest is added to the note before it.
export function sequence(M) {
  const tune = TUNES[M && M.tune]; if (!tune) return [];
  const all = []; for (const n of parse(tune.notes)) { if (n.midi != null) all.push({ midi: n.midi, beats: n.beats }); else if (all.length) all[all.length - 1].beats += n.beats; }
  return M.order ? M.order.flatMap(([a, b]) => all.slice(a - 1, b)) : all;
}
export const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
