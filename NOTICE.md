# Notices

physics-reel is MIT licensed (see LICENSE). The physics, drawing and sound code were written for this project. It uses, but does not include, these open source projects:

- Playwright (Apache-2.0), installed by `npm install`, drives headless Chromium.
- ffmpeg (LGPL/GPL builds), installed separately, for encoding and loudness normalisation.

Bundled:

- `engine/fonts/LilitaOne-Regular.ttf`: Lilita One, Copyright (c) 2011 Juan Montoreano, SIL Open Font License 1.1 (`engine/fonts/LilitaOne-OFL.txt`).
- `engine/fonts/Rubik-Variable.ttf`: Rubik, Copyright 2015 The Rubik Project Authors, SIL Open Font License 1.1 (`engine/fonts/Rubik-OFL.txt`).
- `tools/server.mjs` comes from silver-reel (MIT, Haider Farooq, https://github.com/haiderfarooq3/silver-reel).
- `presets/pictures/van-gogh-self-portrait-1889.jpg`: Vincent van Gogh, Self-Portrait, 1889, National Gallery of Art, Washington, Collection of Mr. and Mrs. John Hay Whitney, 1998.74.5. The painting is in the public domain, the museum's photo is CC0 (https://www.nga.gov/artworks/106382-self-portrait); made smaller. It gives the balls in `picture-pour` their colours.

Music: no recordings, samples, MIDI files or modern arrangements are used. Every sound is synthesized at render time. The melodies in `tools/melodies.mjs` were written out note by note for this project from public-domain compositions:

- Jingle Bells, James Lord Pierpont (1822-1893), published 1857
- Deck the Halls, traditional Welsh melody (Nos Galan)
- In the Hall of the Mountain King, Edvard Grieg (1843-1907), 1875
- The Entertainer, Scott Joplin (1868-1917), 1902
- Ode to Joy, Ludwig van Beethoven (1770-1827), 1824
- Für Elise, Ludwig van Beethoven (1770-1827), 1810
- Rondo alla Turca, Wolfgang Amadeus Mozart (1756-1791), 1783
- Twinkle, Twinkle, Little Star, traditional French melody (Ah! vous dirai-je, maman), 1761
- Greensleeves, traditional English melody
- Canon in D, Johann Pachelbel (1653-1706)
- Prelude in C from The Well-Tempered Clavier, Johann Sebastian Bach (1685-1750), 1722
- William Tell Overture (the gallop of the finale), Gioachino Rossini (1792-1868), 1829
- Can-Can (Infernal Galop) from Orpheus in the Underworld, Jacques Offenbach (1819-1880), 1858
- Flight of the Bumblebee from The Tale of Tsar Saltan, Nikolai Rimsky-Korsakov (1844-1908), 1900
- For He's a Jolly Good Fellow, traditional French melody (Malbrough s'en va-t-en guerre), 18th century
- The Sailor's Hornpipe (The College Hornpipe), traditional, in print since about 1757
- Aquarium from The Carnival of the Animals, Camille Saint-Saëns (1835-1921), 1886 (the notes are in `presets/ocean-depth.json`)
- Gymnopédie No. 1, Erik Satie (1866-1925), 1888 (the notes are in `presets/picture-pour.json`, after the public-domain score of the Mutopia Project)
- Auld Lang Syne, traditional, Scotland, first printed with these words in 1799 (the notes are in `presets/year-in-balls.json`; an old print in the public domain: https://imslp.org/wiki/Auld_lang_syne_(Folk_Songs,_Scottish))
- The Blue Danube, Johann Strauss II (1825-1899), 1867 (the notes are in `engine/sims/balloon-cat.js`)
- Moonlight Sonata (Piano Sonata No. 14, first movement), Ludwig van Beethoven (1770-1827), 1801 (the notes are in `presets/fold-moon.json`)
- The prelude from Carmen, Georges Bizet (1838-1875), 1875 (the notes are in `engine/sims/earth-hole.js`)
- Dance of the Sugar Plum Fairy from The Nutcracker, Pyotr Ilyich Tchaikovsky (1840-1893), 1892 (the notes are in `engine/sims/same-grey.js`)
- The falling scale from the Pas de deux in The Nutcracker, Pyotr Ilyich Tchaikovsky (1840-1893), 1892 (the notes are in `engine/sims/domino-chain.js`, the chords in `presets/domino-chain.json`)

The looks (palettes, hook style, counter, banners, shapes) are original to this project. The genre of satisfying physics clips was the inspiration; no footage, images, logos or names from any channel are used.
